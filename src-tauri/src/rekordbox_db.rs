//! Direct read of Rekordbox 6.x's encrypted SQLite database (`master.db`).
//!
//! Rekordbox keeps the entire user library — tracks, folders, playlists,
//! play counts, cue points — in `~/Library/Pioneer/rekordbox/master.db` on
//! macOS. The DB is SQLCipher-encrypted with a key Pioneer embeds in the
//! Rekordbox binary. The community has reverse-engineered it (see
//! `pyrekordbox`, `RekordCloud`, etc.); the password below is the same one
//! every read-only tool uses for v6.
//!
//! We open the DB read-only, query the playlist tree + tracks, and return an
//! `RbLibrary` shape that's identical to what `read_rekordbox_xml` produces.
//! The rest of SoundDL is unaware of the source.
//!
//! Schema notes (from pyrekordbox):
//! - `djmdPlaylist`     : ID, Name, ParentID, Attribute, Seq, rb_local_deleted
//!     Attribute: 0 = playlist, 1 = folder, 4 = smart-list, 5 = intelligent-mix
//!     ParentID: "root" for top-level entries
//! - `djmdContent`      : ID, Title, ArtistID, AlbumID, KeyID, Length (ms),
//!                        BPM (×100), FolderPath, rb_local_deleted
//! - `djmdSongPlaylist` : PlaylistID, ContentID, TrackNo, rb_local_deleted
//! - `djmdArtist`       : ID, Name
//! - `djmdAlbum`        : ID, Name
//! - `djmdKey`          : ID, ScaleName  (e.g. "1A", "11B" — Camelot)

use crate::error::{AppError, AppResult};
use crate::rekordbox::{RbLibrary, RbPlaylistNode, RbTrack};
use rusqlite::{Connection, OpenFlags, Result as SqlResult};
use std::collections::HashMap;
use std::path::{Path, PathBuf};

/// SQLCipher password for Rekordbox 6.x master.db. Public knowledge.
const RB6_PASSWORD: &str =
    "402fd482c38817c35ffa8ffb8c7d93143b749e7d315df7a81732a1ff43608497";

pub fn default_master_db_path() -> Option<PathBuf> {
    let home = std::env::var_os("HOME")?;
    let mut p = PathBuf::from(home);
    p.push("Library/Pioneer/rekordbox/master.db");
    if p.exists() {
        Some(p)
    } else {
        None
    }
}

/// Open the encrypted master.db read-only and return our cross-platform
/// `RbLibrary` shape (folder/playlist tree + flat track collection).
pub fn read_master_db(path: &Path) -> AppResult<RbLibrary> {
    let conn = Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(map_sqlite_err)?;

    // Set the SQLCipher key BEFORE any other query. The single-quote escaping
    // matters — the password is a hex string, no special chars, but we still
    // route through the parameterized PRAGMA form for safety.
    conn.pragma_update(None, "key", RB6_PASSWORD)
        .map_err(map_sqlite_err)?;
    // Sanity-ping the DB: if the key was wrong, this query fails.
    let _: i64 = conn
        .query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get(0))
        .map_err(|e| {
            AppError::Other(format!(
                "rekordbox master.db unreadable (likely a v7+ key change): {e}"
            ))
        })?;

    let playlists = load_playlists(&conn)?;
    let tracks_by_id = load_tracks(&conn)?;
    let pl_to_track_ids = load_playlist_song_links(&conn)?;

    // Build the tree. djmdPlaylist's `ParentID = "root"` means top-level.
    let mut children_of: HashMap<String, Vec<&PlaylistRow>> = HashMap::new();
    for p in &playlists {
        children_of
            .entry(p.parent_id.clone())
            .or_default()
            .push(p);
    }
    for v in children_of.values_mut() {
        v.sort_by_key(|p| p.seq);
    }

    let root_children: Vec<RbPlaylistNode> = children_of
        .get("root")
        .map(|kids| {
            kids.iter()
                .map(|p| build_node(p, &children_of, &pl_to_track_ids))
                .collect()
        })
        .unwrap_or_default();

    let root = RbPlaylistNode::Folder {
        name: "ROOT".into(),
        children: root_children,
    };

    // Flat track list = every track referenced by a playlist (we don't dump
    // the entire library, just what's needed for the playlists we'll show).
    let referenced: std::collections::HashSet<&String> =
        pl_to_track_ids.values().flatten().collect();
    let tracks: Vec<RbTrack> = referenced
        .iter()
        .filter_map(|id| tracks_by_id.get(*id).cloned())
        .collect();

    Ok(RbLibrary { tracks, root })
}

fn build_node(
    row: &PlaylistRow,
    children_of: &HashMap<String, Vec<&PlaylistRow>>,
    pl_to_track_ids: &HashMap<String, Vec<String>>,
) -> RbPlaylistNode {
    if row.is_folder() {
        let kids = children_of
            .get(&row.id)
            .map(|v| v.iter().map(|p| build_node(p, children_of, pl_to_track_ids)).collect())
            .unwrap_or_default();
        RbPlaylistNode::Folder {
            name: row.name.clone(),
            children: kids,
        }
    } else {
        let track_keys = pl_to_track_ids
            .get(&row.id)
            .cloned()
            .unwrap_or_default();
        RbPlaylistNode::Playlist {
            name: row.name.clone(),
            track_keys,
        }
    }
}

#[derive(Debug)]
struct PlaylistRow {
    id: String,
    name: String,
    parent_id: String,
    attribute: i64,
    seq: i64,
}

impl PlaylistRow {
    fn is_folder(&self) -> bool {
        self.attribute == 1 || self.attribute == 4 || self.attribute == 5
    }
}

fn load_playlists(conn: &Connection) -> AppResult<Vec<PlaylistRow>> {
    let mut stmt = conn
        .prepare(
            "SELECT ID, Name, ParentID, Attribute, COALESCE(Seq, 0) \
             FROM djmdPlaylist \
             WHERE COALESCE(rb_local_deleted, 0) = 0",
        )
        .map_err(map_sqlite_err)?;
    let rows: Vec<PlaylistRow> = stmt
        .query_map([], |r| {
            Ok(PlaylistRow {
                id: r.get::<_, String>(0)?,
                name: r.get::<_, String>(1)?,
                parent_id: r.get::<_, String>(2).unwrap_or_else(|_| "root".into()),
                attribute: r.get::<_, i64>(3).unwrap_or(0),
                seq: r.get::<_, i64>(4).unwrap_or(0),
            })
        })
        .map_err(map_sqlite_err)?
        .filter_map(SqlResult::ok)
        .collect();
    Ok(rows)
}

fn load_tracks(conn: &Connection) -> AppResult<HashMap<String, RbTrack>> {
    // Length is in milliseconds (some Rekordbox versions store it directly in
    // seconds — we detect by magnitude). BPM is stored ×100.
    let mut stmt = conn
        .prepare(
            "SELECT \
                c.ID, \
                COALESCE(c.Title, ''), \
                COALESCE(ar.Name, ''), \
                al.Name, \
                c.Length, \
                c.BPM, \
                k.ScaleName, \
                c.FolderPath \
             FROM djmdContent c \
             LEFT JOIN djmdArtist ar ON ar.ID = c.ArtistID \
             LEFT JOIN djmdAlbum  al ON al.ID = c.AlbumID \
             LEFT JOIN djmdKey    k  ON k.ID  = c.KeyID \
             WHERE COALESCE(c.rb_local_deleted, 0) = 0",
        )
        .map_err(map_sqlite_err)?;

    let mut out = HashMap::new();
    let mut rows = stmt.query([]).map_err(map_sqlite_err)?;
    while let Some(row) = rows.next().map_err(map_sqlite_err)? {
        let id: String = row.get(0).unwrap_or_default();
        if id.is_empty() {
            continue;
        }
        let title: String = row.get(1).unwrap_or_default();
        let artist: String = row.get(2).unwrap_or_default();
        let album: Option<String> = row.get(3).ok();
        let raw_length: Option<i64> = row.get(4).ok();
        let raw_bpm: Option<i64> = row.get(5).ok();
        let key: Option<String> = row.get(6).ok();
        let folder_path: Option<String> = row.get(7).ok();

        let duration_sec = raw_length.map(|n| {
            // Heuristic: > 6000 means it's in milliseconds (so > 100 minutes
            // would be implausible as seconds).
            if n > 6000 { (n / 1000) as u32 } else { n.max(0) as u32 }
        });
        let bpm = raw_bpm.map(|n| (n as f64) / 100.0);
        let absolute_path = folder_path.unwrap_or_default();

        out.insert(
            id.clone(),
            RbTrack {
                track_id: id,
                title,
                artist,
                album,
                duration_sec,
                bpm,
                musical_key: key,
                absolute_path,
            },
        );
    }
    Ok(out)
}

fn load_playlist_song_links(conn: &Connection) -> AppResult<HashMap<String, Vec<String>>> {
    let mut stmt = conn
        .prepare(
            "SELECT PlaylistID, ContentID, COALESCE(TrackNo, 0) \
             FROM djmdSongPlaylist \
             WHERE COALESCE(rb_local_deleted, 0) = 0 \
             ORDER BY PlaylistID, TrackNo",
        )
        .map_err(map_sqlite_err)?;
    let mut out: HashMap<String, Vec<String>> = HashMap::new();
    let mut rows = stmt.query([]).map_err(map_sqlite_err)?;
    while let Some(r) = rows.next().map_err(map_sqlite_err)? {
        let pl_id: String = r.get(0).unwrap_or_default();
        let track_id: String = r.get(1).unwrap_or_default();
        if pl_id.is_empty() || track_id.is_empty() {
            continue;
        }
        out.entry(pl_id).or_default().push(track_id);
    }
    Ok(out)
}

fn map_sqlite_err(e: rusqlite::Error) -> AppError {
    AppError::Other(format!("sqlite: {e}"))
}
