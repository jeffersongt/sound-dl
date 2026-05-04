use crate::error::{AppError, AppResult};
use crate::events::{
    CompletePayload, DownloadStage, ErrorPayload, LogPayload, NeedsReviewPayload, ProgressPayload,
    StatusPayload, EV_COMPLETE, EV_ERROR, EV_LOG, EV_NEEDS_REVIEW, EV_PROGRESS, EV_STATUS,
};
use crate::matcher::{auto_pick, search_sources, SourceMatch, StrictnessConfig};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_shell::process::CommandEvent;
use tauri_plugin_shell::ShellExt;
use tokio::sync::{Mutex, Semaphore};
use tracing::{error, info, warn};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadRequest {
    pub track_id: String,
    pub artist: String,
    pub title: String,
    pub album: Option<String>,
    pub duration_sec: Option<u32>,
    pub tracklist_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadConfig {
    pub download_folder: String,
    /// "mp3-320" (libmp3lame 320 CBR) or "source" (yt-dlp passthrough, no ffmpeg).
    #[serde(default = "default_format")]
    pub output_format: String,
    pub concurrent: usize,
    /// "youtube", "soundcloud" — passed to the matcher.
    #[serde(default = "default_sources")]
    pub enabled_sources: Vec<String>,
    /// "strict" | "normal" | "loose"
    #[serde(default = "default_strictness")]
    pub match_strictness: String,
}

fn default_format() -> String {
    "mp3-320".into()
}

fn default_sources() -> Vec<String> {
    vec!["youtube".into(), "soundcloud".into()]
}

fn default_strictness() -> String {
    "normal".into()
}

pub struct DownloadManager {
    semaphore: Arc<Semaphore>,
    pending_review: Mutex<HashMap<String, Vec<SourceMatch>>>, // track_id -> candidates awaiting select
}

impl DownloadManager {
    pub fn new(concurrent: usize) -> Self {
        Self {
            semaphore: Arc::new(Semaphore::new(concurrent.max(1))),
            pending_review: Mutex::new(HashMap::new()),
        }
    }

    pub async fn enqueue(&self, app: AppHandle, req: DownloadRequest, cfg: DownloadConfig) {
        let sem = self.semaphore.clone();
        let app_clone = app.clone();
        tauri::async_runtime::spawn(async move {
            let permit = match sem.acquire_owned().await {
                Ok(p) => p,
                Err(_) => return,
            };
            run_track_pipeline(&app_clone, req, cfg).await;
            drop(permit);
        });
    }

    pub async fn record_review(&self, track_id: String, candidates: Vec<SourceMatch>) {
        let mut g = self.pending_review.lock().await;
        g.insert(track_id, candidates);
    }

    /// Look up a candidate previously surfaced for review. Matches by source_id.
    pub async fn take_candidate(&self, track_id: &str, source_id: &str) -> Option<SourceMatch> {
        let mut g = self.pending_review.lock().await;
        let list = g.remove(track_id)?;
        list.into_iter().find(|c| c.source_id == source_id)
    }
}

async fn run_track_pipeline(app: &AppHandle, req: DownloadRequest, cfg: DownloadConfig) {
    let track_id = req.track_id.clone();
    if let Err(e) = run_track(app, &req, &cfg).await {
        error!("track {} failed: {e}", track_id);
        let msg = e.to_string();
        let _ = app.emit(
            EV_STATUS,
            StatusPayload { track_id: track_id.clone(), status: "error".into() },
        );
        let _ = app.emit(EV_ERROR, ErrorPayload { track_id, message: msg });
    }
}

async fn run_track(app: &AppHandle, req: &DownloadRequest, cfg: &DownloadConfig) -> AppResult<()> {
    let _ = app.emit(
        EV_STATUS,
        StatusPayload { track_id: req.track_id.clone(), status: "matching".into() },
    );
    let _ = app.emit(
        EV_PROGRESS,
        ProgressPayload {
            track_id: req.track_id.clone(),
            stage: DownloadStage::Matching,
            percent: 0.0,
            bytes_per_sec: None,
            eta_sec: None,
        },
    );
    log(
        app,
        &req.track_id,
        "INFO",
        format!("matching: {} — {}", req.artist, req.title),
    );

    let candidates =
        search_sources(app, &req.artist, &req.title, req.duration_sec, &cfg.enabled_sources)
            .await?;
    if candidates.is_empty() {
        return Err(AppError::NotFound("no source candidates".into()));
    }

    let strictness = StrictnessConfig::from_preset(&cfg.match_strictness);
    let pick = match auto_pick(&candidates, &strictness) {
        Some(p) => p.clone(),
        None => {
            let mgr = app.state::<Arc<DownloadManager>>();
            mgr.record_review(req.track_id.clone(), candidates.clone()).await;
            let _ = app.emit(
                EV_STATUS,
                StatusPayload {
                    track_id: req.track_id.clone(),
                    status: "needs_review".into(),
                },
            );
            let _ = app.emit(
                EV_NEEDS_REVIEW,
                NeedsReviewPayload {
                    track_id: req.track_id.clone(),
                    candidates,
                },
            );
            log(
                app,
                &req.track_id,
                "WARN",
                "low confidence — awaiting review".to_string(),
            );
            return Ok(());
        }
    };

    log(
        app,
        &req.track_id,
        "INFO",
        format!("match: {} via {} (score {:.2})", pick.url, pick.source, pick.score),
    );
    download_and_finalize(app, req, cfg, &pick.url).await
}

/// Public entry used after the user picks a candidate from the review modal.
pub async fn download_and_convert(
    app: &AppHandle,
    req: &DownloadRequest,
    cfg: &DownloadConfig,
    source_url: &str,
) -> AppResult<()> {
    download_and_finalize(app, req, cfg, source_url).await
}

async fn download_and_finalize(
    app: &AppHandle,
    req: &DownloadRequest,
    cfg: &DownloadConfig,
    source_url: &str,
) -> AppResult<()> {
    match cfg.output_format.as_str() {
        "source" => download_source_passthrough(app, req, cfg, source_url).await,
        _ => download_then_transcode_mp3(app, req, cfg, source_url).await,
    }
}

/// Pass-through path: yt-dlp writes directly to the final destination, embedding
/// metadata. No ffmpeg run, no Converting stage. Output extension is whatever
/// yt-dlp picked (.m4a, .opus, .webm).
async fn download_source_passthrough(
    app: &AppHandle,
    req: &DownloadRequest,
    cfg: &DownloadConfig,
    source_url: &str,
) -> AppResult<()> {
    let dir = build_output_dir(cfg, req)?;
    tokio::fs::create_dir_all(&dir).await?;

    let _ = app.emit(
        EV_STATUS,
        StatusPayload {
            track_id: req.track_id.clone(),
            status: "downloading".into(),
        },
    );

    let stem = format!("{} - {}", sanitize(&req.artist), sanitize(&req.title));
    let out_template = dir.join(format!("{stem}.%(ext)s"));

    let mut args: Vec<String> = vec![
        "-f".into(),
        "bestaudio".into(),
        "--no-playlist".into(),
        "--no-warnings".into(),
        "--newline".into(),
        "--embed-metadata".into(),
        "--add-metadata".into(),
        "-o".into(),
        out_template.to_string_lossy().into(),
        source_url.into(),
    ];
    inject_meta_args(&mut args, req);

    let final_path = run_yt_dlp(app, &req.track_id, &args, &dir, &stem, true).await?;

    let _ = app.emit(
        EV_STATUS,
        StatusPayload { track_id: req.track_id.clone(), status: "done".into() },
    );
    let _ = app.emit(
        EV_COMPLETE,
        CompletePayload {
            track_id: req.track_id.clone(),
            file_path: final_path.to_string_lossy().to_string(),
        },
    );
    log(
        app,
        &req.track_id,
        "OK",
        format!("written {} (passthrough)", final_path.display()),
    );
    Ok(())
}

/// Default path: yt-dlp downloads bestaudio into a temp dir, ffmpeg transcodes
/// to MP3 320 CBR with embedded ID3v2 metadata, output lands in the final
/// destination.
async fn download_then_transcode_mp3(
    app: &AppHandle,
    req: &DownloadRequest,
    cfg: &DownloadConfig,
    source_url: &str,
) -> AppResult<()> {
    let temp_dir = app
        .path()
        .app_cache_dir()
        .map_err(|e| AppError::Other(e.to_string()))?
        .join("downloads")
        .join(&req.track_id);
    tokio::fs::create_dir_all(&temp_dir).await?;

    let _ = app.emit(
        EV_STATUS,
        StatusPayload {
            track_id: req.track_id.clone(),
            status: "downloading".into(),
        },
    );

    let temp_template = temp_dir.join(format!("{}.%(ext)s", req.track_id));
    let yt_args: Vec<String> = vec![
        "-f".into(),
        "bestaudio".into(),
        "--no-playlist".into(),
        "--no-warnings".into(),
        "--newline".into(),
        "-o".into(),
        temp_template.to_string_lossy().into(),
        source_url.into(),
    ];
    let tmp_audio = run_yt_dlp(app, &req.track_id, &yt_args, &temp_dir, &req.track_id, false).await?;

    let _ = app.emit(
        EV_STATUS,
        StatusPayload {
            track_id: req.track_id.clone(),
            status: "converting".into(),
        },
    );

    let dir = build_output_dir(cfg, req)?;
    tokio::fs::create_dir_all(&dir).await?;
    let final_path = dir.join(format!(
        "{} - {}.mp3",
        sanitize(&req.artist),
        sanitize(&req.title)
    ));
    run_ffmpeg_mp3(app, &req.track_id, &tmp_audio, &final_path, req).await?;

    let _ = tokio::fs::remove_dir_all(&temp_dir).await;

    let _ = app.emit(
        EV_STATUS,
        StatusPayload { track_id: req.track_id.clone(), status: "done".into() },
    );
    let _ = app.emit(
        EV_COMPLETE,
        CompletePayload {
            track_id: req.track_id.clone(),
            file_path: final_path.to_string_lossy().to_string(),
        },
    );
    log(
        app,
        &req.track_id,
        "OK",
        format!("written {}", final_path.display()),
    );
    Ok(())
}

async fn run_yt_dlp(
    app: &AppHandle,
    track_id: &str,
    args: &[String],
    output_dir: &Path,
    file_stem: &str,
    is_final_output: bool,
) -> AppResult<PathBuf> {
    let shell = app.shell();
    let cmd = shell
        .sidecar("yt-dlp")
        .map_err(|e| AppError::Sidecar(e.to_string()))?
        .args(args.iter().cloned());
    let (mut rx, _child) = cmd
        .spawn()
        .map_err(|e| AppError::Sidecar(format!("spawn yt-dlp: {e}")))?;

    let pct_re = Regex::new(r"\[download\]\s+([\d.]+)%").expect("regex");
    let speed_re = Regex::new(r"at\s+([\d.]+)([KMG])iB/s").expect("regex");
    let eta_re = Regex::new(r"ETA\s+(\d+):(\d+)").expect("regex");

    while let Some(ev) = rx.recv().await {
        match ev {
            CommandEvent::Stdout(b) | CommandEvent::Stderr(b) => {
                if let Ok(s) = String::from_utf8(b) {
                    for line in s.lines() {
                        if let Some(c) = pct_re.captures(line) {
                            let pct: f64 =
                                c.get(1).unwrap().as_str().parse().unwrap_or(0.0) / 100.0;
                            let bps = speed_re.captures(line).map(|c| {
                                let n: f64 = c.get(1).unwrap().as_str().parse().unwrap_or(0.0);
                                let unit = c.get(2).unwrap().as_str();
                                let mul = match unit {
                                    "K" => 1024.0,
                                    "M" => 1024.0 * 1024.0,
                                    "G" => 1024.0 * 1024.0 * 1024.0,
                                    _ => 1.0,
                                };
                                n * mul
                            });
                            let eta = eta_re.captures(line).map(|c| {
                                let m: u64 = c.get(1).unwrap().as_str().parse().unwrap_or(0);
                                let s: u64 = c.get(2).unwrap().as_str().parse().unwrap_or(0);
                                m * 60 + s
                            });
                            let _ = app.emit(
                                EV_PROGRESS,
                                ProgressPayload {
                                    track_id: track_id.to_string(),
                                    stage: DownloadStage::Downloading,
                                    percent: pct,
                                    bytes_per_sec: bps,
                                    eta_sec: eta,
                                },
                            );
                        }
                    }
                }
            }
            CommandEvent::Error(e) => {
                return Err(AppError::Sidecar(format!("yt-dlp error: {e}")));
            }
            CommandEvent::Terminated(t) => {
                if t.code.unwrap_or(1) != 0 {
                    return Err(AppError::Sidecar(format!("yt-dlp exit {:?}", t.code)));
                }
                break;
            }
            _ => {}
        }
    }

    // Find the produced file (yt-dlp picks the extension at runtime).
    let mut entries = tokio::fs::read_dir(output_dir).await?;
    while let Some(e) = entries.next_entry().await? {
        let p = e.path();
        if p.is_file()
            && p.file_stem().and_then(|s| s.to_str()) == Some(file_stem)
            && p.extension().and_then(|e| e.to_str()) != Some("part")
        {
            // For final outputs, surface the path as-is; for temp downloads, also OK.
            let _ = is_final_output;
            return Ok(p);
        }
    }
    Err(AppError::NotFound("yt-dlp output file not found".into()))
}

async fn run_ffmpeg_mp3(
    app: &AppHandle,
    track_id: &str,
    input: &Path,
    output: &Path,
    req: &DownloadRequest,
) -> AppResult<()> {
    let shell = app.shell();
    let mut args: Vec<String> = vec![
        "-y".into(),
        "-i".into(),
        input.to_string_lossy().into(),
        "-codec:a".into(),
        "libmp3lame".into(),
        "-b:a".into(),
        "320k".into(),
        "-id3v2_version".into(),
        "3".into(),
        "-write_xing".into(),
        "1".into(),
        "-metadata".into(),
        format!("title={}", req.title),
        "-metadata".into(),
        format!("artist={}", req.artist),
    ];
    if let Some(a) = &req.album {
        args.push("-metadata".into());
        args.push(format!("album={a}"));
    }
    args.push(output.to_string_lossy().into());

    let cmd = shell
        .sidecar("ffmpeg")
        .map_err(|e| AppError::Sidecar(e.to_string()))?
        .args(args);
    let (mut rx, _child) = cmd
        .spawn()
        .map_err(|e| AppError::Sidecar(format!("spawn ffmpeg: {e}")))?;

    let time_re = Regex::new(r"time=(\d+):(\d+):(\d+\.?\d*)").expect("regex");
    let total_sec = req.duration_sec.unwrap_or(0) as f64;

    while let Some(ev) = rx.recv().await {
        match ev {
            CommandEvent::Stderr(b) | CommandEvent::Stdout(b) => {
                if let Ok(s) = String::from_utf8(b) {
                    if let Some(c) = time_re.captures(&s) {
                        let h: f64 = c.get(1).unwrap().as_str().parse().unwrap_or(0.0);
                        let m: f64 = c.get(2).unwrap().as_str().parse().unwrap_or(0.0);
                        let sec: f64 = c.get(3).unwrap().as_str().parse().unwrap_or(0.0);
                        let cur = h * 3600.0 + m * 60.0 + sec;
                        let pct = if total_sec > 0.0 { (cur / total_sec).min(1.0) } else { 0.0 };
                        let _ = app.emit(
                            EV_PROGRESS,
                            ProgressPayload {
                                track_id: track_id.to_string(),
                                stage: DownloadStage::Converting,
                                percent: pct,
                                bytes_per_sec: None,
                                eta_sec: None,
                            },
                        );
                    }
                }
            }
            CommandEvent::Error(e) => {
                return Err(AppError::Sidecar(format!("ffmpeg error: {e}")));
            }
            CommandEvent::Terminated(t) => {
                if t.code.unwrap_or(1) != 0 {
                    return Err(AppError::Sidecar(format!("ffmpeg exit {:?}", t.code)));
                }
                break;
            }
            _ => {}
        }
    }
    info!("ffmpeg ok for {track_id}");
    Ok(())
}

fn inject_meta_args(_args: &mut [String], _req: &DownloadRequest) {
    // yt-dlp's --embed-metadata already embeds the source's title/artist/etc.
    // We could pass --parse-metadata to override fields, but the source feed
    // is usually correct enough for SoundCloud/YouTube auto-uploaded tracks.
}

fn sanitize(s: &str) -> String {
    s.chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            c if c.is_control() => '-',
            c => c,
        })
        .collect::<String>()
        .trim()
        .to_string()
}

fn build_output_dir(cfg: &DownloadConfig, req: &DownloadRequest) -> AppResult<PathBuf> {
    let folder = expand_home(&cfg.download_folder);
    Ok(Path::new(&folder).join(sanitize(&req.tracklist_name)))
}

fn expand_home(p: &str) -> String {
    if let Some(rest) = p.strip_prefix("~") {
        if let Some(home) = std::env::var_os("HOME") {
            let mut s = home.to_string_lossy().to_string();
            s.push_str(rest);
            return s;
        }
    }
    p.to_string()
}

fn log(app: &AppHandle, track_id: &str, level: &'static str, line: String) {
    let _ = app.emit(
        EV_LOG,
        LogPayload {
            track_id: track_id.to_string(),
            level,
            line: line.clone(),
        },
    );
    match level {
        "WARN" => warn!(track = track_id, "{line}"),
        "ERROR" => error!(track = track_id, "{line}"),
        _ => info!(track = track_id, "{line}"),
    }
}
