use crate::error::{AppError, AppResult};
use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tauri_plugin_shell::process::CommandEvent;
use tauri_plugin_shell::ShellExt;
use tracing::warn;

/// Generalized match candidate. Replaces the old YouTubeMatch shape.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SourceMatch {
    pub source: String, // "youtube" | "soundcloud"
    pub source_id: String,
    pub url: String,
    pub title: String,
    pub artist_or_channel: String,
    pub duration_sec: u32,
    pub thumbnail_url: String,
    pub score: f64,
}

/// Backwards-compat alias used in older callsites.
pub type YouTubeMatch = SourceMatch;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StrictnessConfig {
    /// Top score must be ≥ this for any auto-pick.
    pub auto_pick_floor: f64,
    /// Top must beat second by ≥ this for an auto-pick.
    pub auto_pick_gap: f64,
    /// If top ≥ this, pick regardless of gap (handles the "obvious 1.0" case).
    pub auto_pick_shortcut: f64,
}

impl StrictnessConfig {
    pub fn from_preset(name: &str) -> Self {
        match name {
            "strict" => Self {
                auto_pick_floor: 0.85,
                auto_pick_gap: 0.20,
                auto_pick_shortcut: 1.01, // never shortcuts
            },
            "loose" => Self {
                auto_pick_floor: 0.50,
                auto_pick_gap: 0.05,
                auto_pick_shortcut: 0.85,
            },
            _ => Self {
                // "normal" default
                auto_pick_floor: 0.65,
                auto_pick_gap: 0.10,
                auto_pick_shortcut: 0.95,
            },
        }
    }
}

const QUERY_SUFFIX: &str = "audio";

pub async fn search_sources(
    app: &AppHandle,
    artist: &str,
    title: &str,
    target_duration: Option<u32>,
    enabled_sources: &[String],
) -> AppResult<Vec<SourceMatch>> {
    let query = format!("{artist} {title} {QUERY_SUFFIX}");
    let want_yt = enabled_sources.iter().any(|s| s == "youtube");
    let want_sc = enabled_sources.iter().any(|s| s == "soundcloud");

    let yt_fut = async {
        if want_yt {
            search_one(app, &format!("ytsearch5:{query}"), "youtube").await
        } else {
            Ok(vec![])
        }
    };
    let sc_fut = async {
        if want_sc {
            search_one(app, &format!("scsearch5:{query}"), "soundcloud").await
        } else {
            Ok(vec![])
        }
    };

    let (yt_res, sc_res): (AppResult<Vec<SourceMatch>>, AppResult<Vec<SourceMatch>>) =
        tokio::join!(yt_fut, sc_fut);

    let mut combined: Vec<SourceMatch> = Vec::new();
    let mut yt_count = 0usize;
    let mut sc_count = 0usize;
    match yt_res {
        Ok(mut v) => {
            yt_count = v.len();
            combined.append(&mut v);
        }
        Err(e) => warn!("youtube search failed: {e}"),
    }
    match sc_res {
        Ok(mut v) => {
            sc_count = v.len();
            combined.append(&mut v);
        }
        Err(e) => warn!("soundcloud search failed: {e}"),
    }
    tracing::info!("matcher: {yt_count} YT + {sc_count} SC for '{artist} - {title}'");

    for c in combined.iter_mut() {
        c.score = score_candidate(c, artist, title, target_duration);
        // SoundCloud-first policy: bump every SC candidate so equally-good
        // matches sort above their YouTube counterpart. Niche tracks, edits,
        // bootlegs and unreleased material are mostly on SC; YouTube wins
        // mostly for old / mainstream content. Boost is small enough that an
        // obviously-wrong SC candidate still loses to a clean YT match.
        if c.source == "soundcloud" {
            c.score = (c.score + 0.10).min(1.0);
        }
    }
    combined.sort_by(|a, b| b.score.partial_cmp(&a.score).unwrap_or(std::cmp::Ordering::Equal));

    Ok(combined)
}

async fn search_one(app: &AppHandle, ytdlp_query: &str, source: &str) -> AppResult<Vec<SourceMatch>> {
    tracing::info!("matcher: query {source} '{ytdlp_query}'");
    let lines = run_ytdlp_search_json(app, ytdlp_query).await?;
    let mut out: Vec<SourceMatch> = Vec::new();
    for line in lines {
        if line.trim().is_empty() {
            continue;
        }
        match serde_json::from_str::<RawEntry>(&line) {
            Ok(raw) => {
                let url = raw
                    .webpage_url
                    .or(raw.original_url)
                    .unwrap_or_else(|| match source {
                        "soundcloud" => raw.id.clone(),
                        _ => format!("https://www.youtube.com/watch?v={}", raw.id),
                    });
                let m = SourceMatch {
                    source: source.to_string(),
                    source_id: raw.id,
                    url,
                    title: raw.title.unwrap_or_default(),
                    artist_or_channel: raw.channel.or(raw.uploader).unwrap_or_default(),
                    duration_sec: raw.duration.unwrap_or(0.0).max(0.0).round() as u32,
                    thumbnail_url: raw
                        .thumbnails
                        .as_ref()
                        .and_then(|tl| tl.last())
                        .and_then(|t| t.url.clone())
                        .or(raw.thumbnail)
                        .unwrap_or_default(),
                    score: 0.0,
                };
                out.push(m);
            }
            Err(e) => warn!("yt-dlp json parse failed ({source}): {e}"),
        }
    }
    Ok(out)
}

#[derive(Deserialize)]
struct RawEntry {
    id: String,
    title: Option<String>,
    channel: Option<String>,
    uploader: Option<String>,
    /// SoundCloud reports duration as a float with sub-second precision
    /// (e.g. 360.862), YouTube as an integer. Accept both via f64.
    duration: Option<f64>,
    thumbnail: Option<String>,
    thumbnails: Option<Vec<RawThumb>>,
    webpage_url: Option<String>,
    original_url: Option<String>,
}

#[derive(Deserialize)]
struct RawThumb {
    url: Option<String>,
}

async fn run_ytdlp_search_json(app: &AppHandle, ytdlp_query: &str) -> AppResult<Vec<String>> {
    let shell = app.shell();
    // Keep stdout & stderr separate. The classic footgun: --no-call-home is
    // deprecated in recent yt-dlp builds and prints a deprecation banner to
    // stderr that bypasses --no-warnings, so we just don't pass it.
    let cmd = shell
        .sidecar("yt-dlp")
        .map_err(|e| AppError::Sidecar(e.to_string()))?
        .args([
            ytdlp_query,
            "--no-playlist",
            "--skip-download",
            "--no-warnings",
            "--print",
            "%(.{id,title,channel,uploader,duration,thumbnail,thumbnails,webpage_url,original_url})j",
        ]);
    let (mut rx, _child) = cmd
        .spawn()
        .map_err(|e| AppError::Sidecar(format!("spawn yt-dlp: {e}")))?;

    let mut lines = Vec::new();
    let mut stderr_buf = String::new();
    let mut buffered_stdout = String::new();
    let mut exit_code: Option<i32> = None;

    // Drain the channel until it closes — don't break on `Terminated`. The
    // Tauri shell plugin emits Terminated when waitpid returns, but on some
    // hosts buffered stdout chunks arrive *after* it. Breaking early loses
    // them silently. Looping until rx closes is the safe pattern.
    while let Some(ev) = rx.recv().await {
        match ev {
            CommandEvent::Stdout(b) => {
                if let Ok(s) = String::from_utf8(b) {
                    buffered_stdout.push_str(&s);
                }
            }
            CommandEvent::Stderr(b) => {
                if let Ok(s) = String::from_utf8(b) {
                    stderr_buf.push_str(&s);
                }
            }
            CommandEvent::Error(e) => {
                return Err(AppError::Sidecar(format!("yt-dlp error: {e}")));
            }
            CommandEvent::Terminated(t) => {
                exit_code = t.code;
            }
            _ => {}
        }
    }

    for ln in buffered_stdout.lines() {
        if !ln.trim().is_empty() {
            lines.push(ln.to_string());
        }
    }

    if !stderr_buf.trim().is_empty() {
        // Surface stderr at info level so the running terminal shows it
        // (`RUST_LOG=info`). Lots of helpful diagnostic info lives here when
        // SoundCloud rate-limits or the search returns nothing.
        tracing::info!("yt-dlp stderr ({}): {}", ytdlp_query, stderr_buf.trim());
    }
    tracing::info!(
        "yt-dlp '{}' produced {} JSON lines (exit {:?})",
        ytdlp_query,
        lines.len(),
        exit_code
    );
    Ok(lines)
}

fn score_candidate(
    m: &SourceMatch,
    artist: &str,
    title: &str,
    target_duration: Option<u32>,
) -> f64 {
    let mut score = 0.0;
    let lower_title = m.title.to_lowercase();
    let lower_chan = m.artist_or_channel.to_lowercase();
    let want_artist = artist.to_lowercase();
    let want_title = title.to_lowercase();

    // Title token overlap
    let want_tokens: Vec<&str> = want_title.split_whitespace().collect();
    let hit = want_tokens
        .iter()
        .filter(|t| lower_title.contains(*t))
        .count();
    score += if want_tokens.is_empty() {
        0.0
    } else {
        0.45 * (hit as f64 / want_tokens.len() as f64)
    };

    // Artist appearance in title or channel
    if !want_artist.is_empty()
        && (lower_title.contains(&want_artist) || lower_chan.contains(&want_artist))
    {
        score += 0.25;
    }

    // Channel quality bonuses
    if lower_chan.ends_with("- topic") || lower_chan.contains("vevo") {
        score += 0.10;
    }
    // SoundCloud "verified-ish" signal: uploader matching artist gets a small boost.
    if m.source == "soundcloud" && !want_artist.is_empty() && lower_chan == want_artist {
        score += 0.05;
    }

    // Duration delta
    if let Some(want) = target_duration {
        if want > 0 && m.duration_sec > 0 {
            let delta = (m.duration_sec as i64 - want as i64).abs();
            let factor = if delta <= 3 {
                1.0
            } else if delta <= 10 {
                0.8
            } else if delta <= 30 {
                0.4
            } else {
                0.0
            };
            score += 0.30 * factor;
        }
    } else {
        // No duration target — small flat bonus to avoid tying low.
        score += 0.05;
    }

    score.min(1.0)
}

pub fn auto_pick<'a>(
    candidates: &'a [SourceMatch],
    cfg: &StrictnessConfig,
) -> Option<&'a SourceMatch> {
    let top = candidates.first()?;
    if top.score >= cfg.auto_pick_shortcut {
        return Some(top);
    }
    if top.score < cfg.auto_pick_floor {
        return None;
    }
    if let Some(second) = candidates.get(1) {
        if top.score - second.score < cfg.auto_pick_gap {
            return None;
        }
    }
    Some(top)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn m(score: f64) -> SourceMatch {
        SourceMatch {
            source: "youtube".into(),
            source_id: "x".into(),
            url: "x".into(),
            title: "x".into(),
            artist_or_channel: "x".into(),
            duration_sec: 0,
            thumbnail_url: "".into(),
            score,
        }
    }

    #[test]
    fn shortcut_picks_perfect_score_regardless_of_gap() {
        let cfg = StrictnessConfig::from_preset("normal");
        let cands = vec![m(1.0), m(0.99)];
        assert!(auto_pick(&cands, &cfg).is_some());
    }

    #[test]
    fn normal_requires_gap() {
        let cfg = StrictnessConfig::from_preset("normal");
        let cands = vec![m(0.80), m(0.75)];
        assert!(auto_pick(&cands, &cfg).is_none());
    }

    #[test]
    fn loose_picks_when_strict_doesnt() {
        let cands = vec![m(0.55), m(0.50)];
        assert!(auto_pick(&cands, &StrictnessConfig::from_preset("strict")).is_none());
        assert!(auto_pick(&cands, &StrictnessConfig::from_preset("loose")).is_some());
    }
}
