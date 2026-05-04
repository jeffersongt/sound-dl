use serde::Serialize;

use crate::matcher::YouTubeMatch;

pub const EV_PROGRESS: &str = "download:progress";
pub const EV_STATUS: &str = "download:status";
pub const EV_NEEDS_REVIEW: &str = "download:needs_review";
pub const EV_COMPLETE: &str = "download:complete";
pub const EV_ERROR: &str = "download:error";
pub const EV_LOG: &str = "download:log";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DownloadStage {
    Matching,
    Downloading,
    Converting,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProgressPayload {
    pub track_id: String,
    pub stage: DownloadStage,
    pub percent: f64,
    pub bytes_per_sec: Option<f64>,
    pub eta_sec: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct StatusPayload {
    pub track_id: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct NeedsReviewPayload {
    pub track_id: String,
    pub candidates: Vec<YouTubeMatch>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CompletePayload {
    pub track_id: String,
    pub file_path: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ErrorPayload {
    pub track_id: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct LogPayload {
    pub track_id: String,
    pub level: &'static str,
    pub line: String,
}
