mod commands;
mod downloader;
mod error;
mod events;
mod importer;
mod matcher;
mod rekordbox;
mod rekordbox_db;

pub use error::{AppError, AppResult};

use std::sync::Arc;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _ = tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info,sounddl=debug")),
        )
        .try_init();

    let manager = Arc::new(downloader::DownloadManager::new(3));

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .manage(manager)
        .invoke_handler(tauri::generate_handler![
            commands::ping,
            commands::import_spotify_url,
            commands::search_sources_cmd,
            commands::enqueue_download,
            commands::select_match,
            commands::export_rekordbox_xml,
            commands::detect_rekordbox_path,
            commands::read_rekordbox_xml,
            commands::read_rekordbox_master_db,
            commands::reveal_path,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
