use crate::downloader::{download_and_convert, DownloadConfig, DownloadManager, DownloadRequest};
use crate::error::{AppError, AppResult};
use crate::importer::{scrape_spotify_public, ImportedTracklist};
use crate::matcher::{search_sources, SourceMatch};
use crate::rekordbox::{
    detect_rekordbox_path as detect_path, export_xml, read_rekordbox_xml as read_xml,
    ExportSummary, RbCollection, RbLibrary, RekordboxPathInfo,
};
use crate::rekordbox_db;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};

#[tauri::command]
pub fn ping() -> &'static str {
    "pong"
}

/// Expand ~ to the user's home dir and reveal the path in the host file
/// manager. If the path is a file, the parent folder opens with the file
/// selected; if it's a folder, the folder opens.
///
/// Tauri's plugin-opener `openPath` doesn't expand `~`, so we wrap the resolve
/// + open in one Rust call that returns clear errors if the path is missing.
#[tauri::command]
pub async fn reveal_path(path: String) -> AppResult<()> {
    use std::path::PathBuf;
    use std::process::Command;

    let resolved: PathBuf = if let Some(rest) = path.strip_prefix("~") {
        let home = std::env::var_os("HOME").ok_or_else(|| {
            AppError::Other("HOME is not set; can't expand ~".into())
        })?;
        let mut p = PathBuf::from(home);
        if let Some(rest) = rest.strip_prefix('/') {
            p.push(rest);
        } else if !rest.is_empty() {
            p.push(rest);
        }
        p
    } else {
        PathBuf::from(&path)
    };

    if !resolved.exists() {
        return Err(AppError::NotFound(format!(
            "path does not exist: {}",
            resolved.display()
        )));
    }

    #[cfg(target_os = "macos")]
    {
        // -R reveals the item in Finder (selects it inside its parent).
        Command::new("open")
            .arg("-R")
            .arg(&resolved)
            .spawn()
            .map_err(|e| AppError::Other(format!("open failed: {e}")))?;
        return Ok(());
    }

    #[cfg(target_os = "windows")]
    {
        // /select, expects a comma + the path; works for both files and folders.
        Command::new("explorer")
            .arg(format!("/select,{}", resolved.display()))
            .spawn()
            .map_err(|e| AppError::Other(format!("explorer failed: {e}")))?;
        return Ok(());
    }

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        // Linux: try xdg-open on the parent dir; reveal-with-selection isn't standard.
        let target = if resolved.is_file() {
            resolved.parent().map(|p| p.to_path_buf()).unwrap_or(resolved)
        } else {
            resolved
        };
        Command::new("xdg-open")
            .arg(&target)
            .spawn()
            .map_err(|e| AppError::Other(format!("xdg-open failed: {e}")))?;
        Ok(())
    }
}

#[tauri::command]
pub async fn import_spotify_url(url: String) -> AppResult<ImportedTracklist> {
    scrape_spotify_public(&url).await
}

#[tauri::command]
pub async fn search_sources_cmd(
    app: AppHandle,
    artist: String,
    title: String,
    duration_sec: Option<u32>,
    enabled_sources: Option<Vec<String>>,
) -> AppResult<Vec<SourceMatch>> {
    let sources = enabled_sources.unwrap_or_else(|| vec!["youtube".into(), "soundcloud".into()]);
    search_sources(&app, &artist, &title, duration_sec, &sources).await
}

#[tauri::command]
pub async fn enqueue_download(
    app: AppHandle,
    mgr: State<'_, Arc<DownloadManager>>,
    req: DownloadRequest,
    cfg: DownloadConfig,
) -> AppResult<()> {
    mgr.enqueue(app, req, cfg).await;
    Ok(())
}

#[tauri::command]
pub async fn export_rekordbox_xml(
    out_path: String,
    collection: RbCollection,
) -> AppResult<ExportSummary> {
    export_xml(&collection, &PathBuf::from(out_path)).await
}

#[tauri::command]
pub async fn detect_rekordbox_path() -> AppResult<Option<RekordboxPathInfo>> {
    Ok(detect_path())
}

#[tauri::command]
pub async fn read_rekordbox_xml(path: String) -> AppResult<Option<RbLibrary>> {
    read_xml(&PathBuf::from(path)).await
}

/// Read the encrypted Rekordbox 6 master.db directly. Returns None when the
/// DB isn't found at the standard path. The heavy crypto + sqlite work runs
/// off the async runtime via spawn_blocking so it doesn't stall events.
#[tauri::command]
pub async fn read_rekordbox_master_db(path: Option<String>) -> AppResult<Option<RbLibrary>> {
    let resolved = match path {
        Some(p) if !p.is_empty() => PathBuf::from(p),
        _ => match rekordbox_db::default_master_db_path() {
            Some(p) => p,
            None => return Ok(None),
        },
    };
    if !resolved.exists() {
        return Ok(None);
    }
    let lib = tokio::task::spawn_blocking(move || rekordbox_db::read_master_db(&resolved))
        .await
        .map_err(|e| AppError::Other(format!("join error: {e}")))??;
    Ok(Some(lib))
}

#[tauri::command]
pub async fn select_match(
    app: AppHandle,
    mgr: State<'_, Arc<DownloadManager>>,
    track_id: String,
    source_id: String,
    req: DownloadRequest,
    cfg: DownloadConfig,
) -> AppResult<()> {
    let pick = mgr
        .take_candidate(&track_id, &source_id)
        .await
        .ok_or_else(|| AppError::NotFound("candidate not found in pending review".into()))?;
    let app_clone = app.clone();
    let req_clone = req.clone();
    let cfg_clone = cfg.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = download_and_convert(&app_clone, &req_clone, &cfg_clone, &pick.url).await {
            let _ = app_clone.emit(
                "download:error",
                serde_json::json!({"track_id": req_clone.track_id, "message": e.to_string()}),
            );
        }
    });
    Ok(())
}
