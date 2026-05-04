use crate::error::{AppError, AppResult};
use regex::Regex;
use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportedTrack {
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub duration_sec: Option<u32>,
    pub spotify_url: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImportedTracklist {
    pub name: String,
    pub source: String,
    pub tracks: Vec<ImportedTrack>,
}

const UA: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";

fn extract_playlist_id(url: &str) -> AppResult<String> {
    let re = Regex::new(r#"(?:open\.spotify\.com/(?:embed/)?playlist/|spotify:playlist:)([A-Za-z0-9]{16,32})"#)
        .map_err(|e| AppError::Other(e.to_string()))?;
    re.captures(url)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .ok_or_else(|| AppError::InvalidInput(format!("not a Spotify playlist URL: {url}")))
}

pub async fn scrape_spotify_public(url: &str) -> AppResult<ImportedTracklist> {
    let id = extract_playlist_id(url)?;
    let embed_url = format!("https://open.spotify.com/embed/playlist/{id}");
    let client = reqwest::Client::builder()
        .user_agent(UA)
        .gzip(true)
        .build()?;
    let res = client.get(&embed_url).send().await?;
    if !res.status().is_success() {
        return Err(AppError::Scrape(format!(
            "embed fetch returned HTTP {}",
            res.status()
        )));
    }
    let html = res.text().await?;
    parse_embed_html(&html, &id)
}

fn parse_embed_html(html: &str, _id: &str) -> AppResult<ImportedTracklist> {
    let doc = Html::parse_document(html);
    let sel = Selector::parse("script#__NEXT_DATA__").map_err(|e| AppError::Other(e.to_string()))?;
    let script = doc
        .select(&sel)
        .next()
        .ok_or_else(|| AppError::Scrape("no __NEXT_DATA__ script found".into()))?;
    let json_text = script.text().collect::<String>();
    let v: serde_json::Value = serde_json::from_str(&json_text)?;

    // Modern embed shape: props.pageProps.state.data.entity.{name, trackList[]}
    let entity = v
        .pointer("/props/pageProps/state/data/entity")
        .ok_or_else(|| AppError::Scrape("entity path missing".into()))?;

    let name = entity
        .get("name")
        .and_then(|n| n.as_str())
        .unwrap_or("Imported playlist")
        .to_string();

    let track_list = entity
        .get("trackList")
        .and_then(|t| t.as_array())
        .ok_or_else(|| AppError::Scrape("trackList missing or wrong shape".into()))?;

    let tracks: Vec<ImportedTrack> = track_list
        .iter()
        .filter_map(|t| {
            let title = t.get("title").and_then(|v| v.as_str())?.to_string();
            // artists is an array of { name } in the modern embed shape, or a string in older snapshots
            let artist = match t.get("subtitle").and_then(|v| v.as_str()) {
                Some(sub) => sub.split(',').next().unwrap_or("").trim().to_string(),
                None => t
                    .get("artists")
                    .and_then(|a| a.as_array())
                    .and_then(|arr| arr.first())
                    .and_then(|first| first.get("name"))
                    .and_then(|n| n.as_str())
                    .unwrap_or("")
                    .to_string(),
            };
            if artist.is_empty() {
                return None;
            }
            let duration_sec = t
                .get("duration")
                .and_then(|d| d.as_u64())
                .map(|ms| (ms / 1000) as u32);
            let spotify_url = t
                .get("uri")
                .and_then(|u| u.as_str())
                .map(|uri| uri_to_url(uri));
            Some(ImportedTrack {
                title,
                artist,
                album: t
                    .get("album")
                    .and_then(|a| a.get("name"))
                    .and_then(|n| n.as_str())
                    .map(String::from),
                duration_sec,
                spotify_url,
            })
        })
        .collect();

    if tracks.is_empty() {
        return Err(AppError::Scrape(
            "no tracks parsed (Spotify may have changed their embed shape)".into(),
        ));
    }

    Ok(ImportedTracklist {
        name,
        source: "spotify-url".into(),
        tracks,
    })
}

fn uri_to_url(uri: &str) -> String {
    if let Some(id) = uri.strip_prefix("spotify:track:") {
        return format!("https://open.spotify.com/track/{id}");
    }
    uri.to_string()
}
