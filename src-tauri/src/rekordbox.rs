use crate::error::{AppError, AppResult};
use percent_encoding::{percent_decode_str, utf8_percent_encode, AsciiSet, NON_ALPHANUMERIC};
use quick_xml::events::attributes::Attribute;
use quick_xml::events::{BytesDecl, BytesEnd, BytesStart, BytesText, Event};
use quick_xml::reader::Reader;
use quick_xml::writer::Writer;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use tokio::fs;

// ───────── Existing track / tracklist / collection types ─────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RbTrack {
    pub track_id: String,
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub duration_sec: Option<u32>,
    pub bpm: Option<f64>,
    pub musical_key: Option<String>,
    pub absolute_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RbTracklist {
    pub name: String,
    pub track_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RbCollection {
    pub tracks: Vec<RbTrack>,
    pub tracklists: Vec<RbTracklist>,
    /// Optional: when exporting via the tree editor, this carries the full
    /// nested structure. Falls back to a flat tracklists list when absent.
    #[serde(default)]
    pub tree: Option<RbPlaylistNode>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ExportSummary {
    pub xml_path: String,
    pub tracks_exported: usize,
    pub tracklists_exported: usize,
}

// ───────── Tree editor types ─────────

/// Recursive node used by the tree editor / merge logic.
/// Matches the JS `RbPlaylistNode` shape (a TS discriminated union).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum RbPlaylistNode {
    Folder { name: String, children: Vec<RbPlaylistNode> },
    Playlist { name: String, track_keys: Vec<String> },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RbLibrary {
    pub tracks: Vec<RbTrack>,
    pub root: RbPlaylistNode,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RekordboxPathInfo {
    pub config_dir: String,
    pub default_xml_path: String,
    /// Full path to a rekordbox.xml file (or sounddl.xml) we found.
    pub existing_xml_path: Option<String>,
    pub installed: bool,
}

// ───────── URL encoding for `Location` ─────────

const PATH_ENCODE: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'/')
    .remove(b'.')
    .remove(b'-')
    .remove(b'_');

fn location_url(path: &str) -> String {
    let encoded: String = utf8_percent_encode(path, PATH_ENCODE).to_string();
    if encoded.starts_with('/') {
        format!("file://localhost{encoded}")
    } else {
        format!("file://localhost/{encoded}")
    }
}

fn location_from_url(loc: &str) -> String {
    let s = loc.strip_prefix("file://localhost").unwrap_or(loc);
    let s = s.strip_prefix("file://").unwrap_or(s);
    percent_decode_str(s).decode_utf8_lossy().to_string()
}

// ───────── Generator (writer) ─────────

pub fn generate_xml(coll: &RbCollection) -> AppResult<String> {
    let mut writer = Writer::new(Cursor::new(Vec::<u8>::new()));
    writer
        .write_event(Event::Decl(BytesDecl::new("1.0", Some("UTF-8"), None)))
        .map_err(|e| AppError::Xml(e.to_string()))?;

    let mut root = BytesStart::new("DJ_PLAYLISTS");
    root.push_attribute(("Version", "1.0.0"));
    writer
        .write_event(Event::Start(root))
        .map_err(|e| AppError::Xml(e.to_string()))?;

    let mut product = BytesStart::new("PRODUCT");
    product.push_attribute(("Name", "SoundDL"));
    product.push_attribute(("Version", "1.0.0"));
    product.push_attribute(("Company", "SoundDL"));
    writer
        .write_event(Event::Empty(product))
        .map_err(|e| AppError::Xml(e.to_string()))?;

    // Build a map of track_id -> numeric TrackID for the playlist refs.
    let mut id_map: HashMap<String, String> = HashMap::new();
    let mut col_start = BytesStart::new("COLLECTION");
    col_start.push_attribute(("Entries", coll.tracks.len().to_string().as_str()));
    writer
        .write_event(Event::Start(col_start))
        .map_err(|e| AppError::Xml(e.to_string()))?;

    for (i, t) in coll.tracks.iter().enumerate() {
        let numeric = (i + 1).to_string();
        id_map.insert(t.track_id.clone(), numeric.clone());
        let mut tr = BytesStart::new("TRACK");
        tr.push_attribute(("TrackID", numeric.as_str()));
        tr.push_attribute(("Name", t.title.as_str()));
        tr.push_attribute(("Artist", t.artist.as_str()));
        if let Some(a) = &t.album {
            tr.push_attribute(("Album", a.as_str()));
        }
        let kind = match Path::new(&t.absolute_path)
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_lowercase())
            .as_deref()
        {
            Some("wav") => "WAV File",
            Some("mp3") => "MP3 File",
            Some("m4a") | Some("aac") => "M4A File",
            Some("flac") => "FLAC File",
            Some("aif") | Some("aiff") => "AIFF File",
            _ => "Audio File",
        };
        tr.push_attribute(("Kind", kind));
        let dur_string;
        if let Some(d) = t.duration_sec {
            dur_string = d.to_string();
            tr.push_attribute(("TotalTime", dur_string.as_str()));
        }
        let bpm_string;
        if let Some(b) = t.bpm {
            bpm_string = format!("{b:.2}");
            tr.push_attribute(("AverageBpm", bpm_string.as_str()));
        }
        if let Some(k) = &t.musical_key {
            tr.push_attribute(("Tonality", k.as_str()));
        }
        let loc = location_url(&t.absolute_path);
        tr.push_attribute(("Location", loc.as_str()));
        writer
            .write_event(Event::Empty(tr))
            .map_err(|e| AppError::Xml(e.to_string()))?;
    }
    writer
        .write_event(Event::End(BytesEnd::new("COLLECTION")))
        .map_err(|e| AppError::Xml(e.to_string()))?;

    // Playlists tree
    writer
        .write_event(Event::Start(BytesStart::new("PLAYLISTS")))
        .map_err(|e| AppError::Xml(e.to_string()))?;
    let mut root_node = BytesStart::new("NODE");
    root_node.push_attribute(("Type", "0"));
    root_node.push_attribute(("Name", "ROOT"));
    let root_count;
    if let Some(tree) = &coll.tree {
        root_count = match tree {
            RbPlaylistNode::Folder { children, .. } => children.len(),
            RbPlaylistNode::Playlist { .. } => 1,
        };
    } else {
        root_count = coll.tracklists.len();
    }
    root_node.push_attribute(("Count", root_count.to_string().as_str()));
    writer
        .write_event(Event::Start(root_node))
        .map_err(|e| AppError::Xml(e.to_string()))?;

    if let Some(tree) = &coll.tree {
        // Write the user-curated tree. Skip the synthetic outer Folder("ROOT")
        // if present — its children become the root's direct children.
        match tree {
            RbPlaylistNode::Folder { children, .. } => {
                for child in children {
                    write_node(&mut writer, child, &id_map)?;
                }
            }
            other => write_node(&mut writer, other, &id_map)?,
        }
    } else {
        for tl in &coll.tracklists {
            let pl = RbPlaylistNode::Playlist {
                name: tl.name.clone(),
                track_keys: tl.track_ids.clone(),
            };
            write_node(&mut writer, &pl, &id_map)?;
        }
    }

    writer
        .write_event(Event::End(BytesEnd::new("NODE")))
        .map_err(|e| AppError::Xml(e.to_string()))?;
    writer
        .write_event(Event::End(BytesEnd::new("PLAYLISTS")))
        .map_err(|e| AppError::Xml(e.to_string()))?;

    writer
        .write_event(Event::Text(BytesText::new("\n")))
        .map_err(|e| AppError::Xml(e.to_string()))?;
    writer
        .write_event(Event::End(BytesEnd::new("DJ_PLAYLISTS")))
        .map_err(|e| AppError::Xml(e.to_string()))?;

    let bytes = writer.into_inner().into_inner();
    Ok(String::from_utf8(bytes).map_err(|e| AppError::Xml(e.to_string()))?)
}

fn write_node(
    writer: &mut Writer<Cursor<Vec<u8>>>,
    node: &RbPlaylistNode,
    id_map: &HashMap<String, String>,
) -> AppResult<()> {
    match node {
        RbPlaylistNode::Folder { name, children } => {
            let mut folder = BytesStart::new("NODE");
            folder.push_attribute(("Type", "0"));
            folder.push_attribute(("Name", name.as_str()));
            folder.push_attribute(("Count", children.len().to_string().as_str()));
            writer
                .write_event(Event::Start(folder))
                .map_err(|e| AppError::Xml(e.to_string()))?;
            for c in children {
                write_node(writer, c, id_map)?;
            }
            writer
                .write_event(Event::End(BytesEnd::new("NODE")))
                .map_err(|e| AppError::Xml(e.to_string()))?;
        }
        RbPlaylistNode::Playlist { name, track_keys } => {
            let entries: Vec<&str> = track_keys
                .iter()
                .filter_map(|tid| id_map.get(tid).map(|s| s.as_str()))
                .collect();
            let mut pl = BytesStart::new("NODE");
            pl.push_attribute(("Type", "1"));
            pl.push_attribute(("Name", name.as_str()));
            pl.push_attribute(("KeyType", "0"));
            let entries_str = entries.len().to_string();
            pl.push_attribute(("Entries", entries_str.as_str()));
            writer
                .write_event(Event::Start(pl))
                .map_err(|e| AppError::Xml(e.to_string()))?;
            for key in entries {
                let mut tr_ref = BytesStart::new("TRACK");
                tr_ref.push_attribute(("Key", key));
                writer
                    .write_event(Event::Empty(tr_ref))
                    .map_err(|e| AppError::Xml(e.to_string()))?;
            }
            writer
                .write_event(Event::End(BytesEnd::new("NODE")))
                .map_err(|e| AppError::Xml(e.to_string()))?;
        }
    }
    Ok(())
}

// ───────── Reader / parser ─────────

pub async fn read_rekordbox_xml(path: &Path) -> AppResult<Option<RbLibrary>> {
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(path).await?;
    let lib = parse_rekordbox_xml(&content)?;
    Ok(Some(lib))
}

pub fn parse_rekordbox_xml(xml: &str) -> AppResult<RbLibrary> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);

    let mut tracks: Vec<RbTrack> = Vec::new();
    // Map TrackID (in XML) -> our stable track_id (we reuse the same string).
    let mut in_collection = false;
    let mut in_playlists = false;

    // Stack of in-progress nodes for the playlists section.
    let mut node_stack: Vec<RbPlaylistNode> = Vec::new();
    let mut buf = Vec::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Err(e) => return Err(AppError::Xml(format!("xml parse: {e}"))),
            Ok(Event::Eof) => break,
            Ok(Event::Start(e)) => {
                let name = e.name();
                let local = name.as_ref();
                if local == b"COLLECTION" {
                    in_collection = true;
                } else if local == b"PLAYLISTS" {
                    in_playlists = true;
                } else if local == b"NODE" && in_playlists {
                    let n = parse_playlist_node(&e, false)?;
                    node_stack.push(n);
                }
            }
            Ok(Event::Empty(e)) => {
                let name = e.name();
                let local = name.as_ref();
                if local == b"TRACK" && in_collection {
                    if let Some(t) = parse_collection_track(&e)? {
                        tracks.push(t);
                    }
                } else if local == b"TRACK" && in_playlists {
                    if let Some(top) = node_stack.last_mut() {
                        if let RbPlaylistNode::Playlist { track_keys, .. } = top {
                            if let Some(key) = attr_value(&e, b"Key")? {
                                track_keys.push(key);
                            }
                        }
                    }
                } else if local == b"NODE" && in_playlists {
                    // Empty NODE — rare but possible (empty folder/playlist)
                    let n = parse_playlist_node(&e, true)?;
                    if let Some(top) = node_stack.last_mut() {
                        if let RbPlaylistNode::Folder { children, .. } = top {
                            children.push(n);
                        }
                    } else {
                        node_stack.push(n);
                    }
                }
            }
            Ok(Event::End(e)) => {
                let name = e.name();
                let local = name.as_ref();
                if local == b"COLLECTION" {
                    in_collection = false;
                } else if local == b"PLAYLISTS" {
                    in_playlists = false;
                } else if local == b"NODE" && in_playlists {
                    if node_stack.len() > 1 {
                        let finished = node_stack.pop().unwrap();
                        if let Some(parent) = node_stack.last_mut() {
                            if let RbPlaylistNode::Folder { children, .. } = parent {
                                children.push(finished);
                            }
                        }
                    }
                }
            }
            _ => {}
        }
        buf.clear();
    }

    let root = node_stack.pop().unwrap_or(RbPlaylistNode::Folder {
        name: "ROOT".into(),
        children: Vec::new(),
    });

    Ok(RbLibrary { tracks, root })
}

fn parse_playlist_node(e: &BytesStart<'_>, _empty: bool) -> AppResult<RbPlaylistNode> {
    let kind = attr_value(e, b"Type")?.unwrap_or_else(|| "0".into());
    let name = attr_value(e, b"Name")?.unwrap_or_else(|| "Untitled".into());
    if kind == "1" {
        Ok(RbPlaylistNode::Playlist { name, track_keys: Vec::new() })
    } else {
        Ok(RbPlaylistNode::Folder { name, children: Vec::new() })
    }
}

fn parse_collection_track(e: &BytesStart<'_>) -> AppResult<Option<RbTrack>> {
    let track_id = attr_value(e, b"TrackID")?.unwrap_or_default();
    let title = attr_value(e, b"Name")?.unwrap_or_default();
    let artist = attr_value(e, b"Artist")?.unwrap_or_default();
    let album = attr_value(e, b"Album")?;
    let duration_sec = attr_value(e, b"TotalTime")?.and_then(|s| s.parse::<u32>().ok());
    let bpm = attr_value(e, b"AverageBpm")?.and_then(|s| s.parse::<f64>().ok());
    let musical_key = attr_value(e, b"Tonality")?;
    let location = attr_value(e, b"Location")?.unwrap_or_default();
    let absolute_path = location_from_url(&location);
    if track_id.is_empty() || absolute_path.is_empty() {
        return Ok(None);
    }
    Ok(Some(RbTrack {
        track_id,
        title,
        artist,
        album,
        duration_sec,
        bpm,
        musical_key,
        absolute_path,
    }))
}

fn attr_value(e: &BytesStart<'_>, name: &[u8]) -> AppResult<Option<String>> {
    for attr in e.attributes() {
        let attr: Attribute = attr.map_err(|err| AppError::Xml(err.to_string()))?;
        if attr.key.as_ref() == name {
            let v = attr
                .unescape_value()
                .map_err(|err| AppError::Xml(err.to_string()))?;
            return Ok(Some(v.into_owned()));
        }
    }
    Ok(None)
}

// ───────── Export (atomic write + .bak) ─────────

pub async fn export_xml(coll: &RbCollection, out_path: &Path) -> AppResult<ExportSummary> {
    if let Some(parent) = out_path.parent() {
        fs::create_dir_all(parent).await?;
    }
    let xml = generate_xml(coll)?;

    // Backup any existing file before overwriting (best-effort).
    if out_path.exists() {
        let bak = out_path.with_extension("xml.bak");
        let _ = fs::copy(out_path, &bak).await;
    }

    // Atomic write: write to .tmp, fsync via sync_all (implicit on close on
    // tokio-fs), then rename over the destination.
    let tmp = out_path.with_extension("xml.tmp");
    fs::write(&tmp, xml).await?;
    fs::rename(&tmp, out_path).await?;

    // Tracklist count is meaningful when the simple flat structure is used.
    let tracklists_exported = coll
        .tree
        .as_ref()
        .map(count_playlists_in_tree)
        .unwrap_or(coll.tracklists.len());

    Ok(ExportSummary {
        xml_path: out_path.to_string_lossy().to_string(),
        tracks_exported: coll.tracks.len(),
        tracklists_exported,
    })
}

fn count_playlists_in_tree(node: &RbPlaylistNode) -> usize {
    match node {
        RbPlaylistNode::Folder { children, .. } => children.iter().map(count_playlists_in_tree).sum(),
        RbPlaylistNode::Playlist { .. } => 1,
    }
}

// ───────── Auto-detect Rekordbox config path (per OS) ─────────

pub fn detect_rekordbox_path() -> Option<RekordboxPathInfo> {
    let (config_dir, candidate_xml_names, install_check) = if cfg!(target_os = "macos") {
        let home = std::env::var_os("HOME")?;
        let mut p = PathBuf::from(home);
        p.push("Library/Pioneer/rekordbox");
        let installed = std::path::Path::new("/Applications").read_dir().ok().is_some_and(|mut it| {
            it.any(|entry| match entry {
                Ok(e) => {
                    let name = e.file_name().to_string_lossy().to_lowercase();
                    name.starts_with("rekordbox") && name.ends_with(".app")
                }
                Err(_) => false,
            })
        });
        (p, vec!["sounddl.xml", "rekordbox.xml"], installed)
    } else if cfg!(target_os = "windows") {
        let appdata = std::env::var_os("APPDATA")?;
        let mut p = PathBuf::from(appdata);
        p.push("Pioneer\\rekordbox");
        // Windows install detection skipped — registry lookup is heavy. Return false; user can ignore.
        (p, vec!["sounddl.xml", "rekordbox.xml"], false)
    } else {
        // Linux / others: best-effort default; Rekordbox isn't officially supported.
        let home = std::env::var_os("HOME")?;
        let mut p = PathBuf::from(home);
        p.push(".config/rekordbox");
        (p, vec!["sounddl.xml"], false)
    };

    let default_xml_path = config_dir.join("sounddl.xml").to_string_lossy().to_string();
    let existing_xml_path = candidate_xml_names.iter().find_map(|name| {
        let p = config_dir.join(name);
        if p.exists() {
            Some(p.to_string_lossy().to_string())
        } else {
            None
        }
    });

    Some(RekordboxPathInfo {
        config_dir: config_dir.to_string_lossy().to_string(),
        default_xml_path,
        existing_xml_path,
        installed: install_check,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trip_simple_collection() {
        let coll = RbCollection {
            tracks: vec![RbTrack {
                track_id: "abc".into(),
                title: "Signal Drift".into(),
                artist: "Anika Vox".into(),
                album: Some("Untitled Machines".into()),
                duration_sec: Some(444),
                bpm: None,
                musical_key: None,
                absolute_path: "/tmp/Anika Vox - Signal Drift.mp3".into(),
            }],
            tracklists: vec![RbTracklist {
                name: "Test set".into(),
                track_ids: vec!["abc".into()],
            }],
            tree: None,
        };
        let xml = generate_xml(&coll).expect("generate");
        let parsed = parse_rekordbox_xml(&xml).expect("parse");
        assert_eq!(parsed.tracks.len(), 1);
        assert_eq!(parsed.tracks[0].title, "Signal Drift");
        assert_eq!(parsed.tracks[0].absolute_path, "/tmp/Anika Vox - Signal Drift.mp3");
        match &parsed.root {
            RbPlaylistNode::Folder { children, .. } => {
                assert_eq!(children.len(), 1);
                if let RbPlaylistNode::Playlist { name, track_keys } = &children[0] {
                    assert_eq!(name, "Test set");
                    assert_eq!(track_keys.len(), 1);
                } else {
                    panic!("expected Playlist child");
                }
            }
            _ => panic!("expected Folder root"),
        }
    }

    #[test]
    fn nested_tree_roundtrip() {
        let tree = RbPlaylistNode::Folder {
            name: "ROOT".into(),
            children: vec![RbPlaylistNode::Folder {
                name: "Sets".into(),
                children: vec![RbPlaylistNode::Playlist {
                    name: "Saturday".into(),
                    track_keys: vec!["t1".into()],
                }],
            }],
        };
        let coll = RbCollection {
            tracks: vec![RbTrack {
                track_id: "t1".into(),
                title: "Foo".into(),
                artist: "Bar".into(),
                album: None,
                duration_sec: None,
                bpm: None,
                musical_key: None,
                absolute_path: "/tmp/foo.mp3".into(),
            }],
            tracklists: vec![],
            tree: Some(tree),
        };
        let xml = generate_xml(&coll).expect("generate");
        let parsed = parse_rekordbox_xml(&xml).expect("parse");
        match &parsed.root {
            RbPlaylistNode::Folder { children, .. } => {
                assert_eq!(children.len(), 1);
                match &children[0] {
                    RbPlaylistNode::Folder { name, children } => {
                        assert_eq!(name, "Sets");
                        assert_eq!(children.len(), 1);
                    }
                    _ => panic!("expected Folder"),
                }
            }
            _ => panic!("expected Folder root"),
        }
    }

    #[test]
    fn location_url_decoding_roundtrips_spaces() {
        let original = "/Users/me/My Music/Track Name.mp3";
        let url = location_url(original);
        let decoded = location_from_url(&url);
        assert_eq!(decoded, original);
    }
}
