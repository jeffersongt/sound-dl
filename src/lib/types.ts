export type TrackStatus =
  | "ready"
  | "queued"
  | "matching"
  | "downloading"
  | "converting"
  | "done"
  | "error"
  | "low_match"
  | "no_match";

export type TracklistSource = "spotify-url" | "exportify-csv" | "generic-csv" | "txt" | "manual";

export type SourcePlatform = "youtube" | "soundcloud";

export type OutputFormat = "mp3-320" | "source";

export type MatchStrictness = "strict" | "normal" | "loose";

export type Theme = "dark" | "light" | "system";

/**
 * Cross-platform match candidate. Replaces the old YouTubeMatch.
 * Both YouTube and SoundCloud results carry the same shape.
 */
export interface SourceMatch {
  source: SourcePlatform;
  source_id: string;
  url: string;
  title: string;
  artist_or_channel: string;
  duration_sec: number;
  thumbnail_url: string;
  score: number;
}

/** Legacy alias — kept until all call sites migrate. */
export type YouTubeMatch = SourceMatch;

export interface Track {
  id: string;
  artist: string;
  title: string;
  album?: string;
  duration_sec?: number;
  bpm?: number;
  musical_key?: string;
  spotify_url?: string;
  status: TrackStatus;
  download_path?: string;
  match_candidates?: SourceMatch[];
  selected_video_id?: string;
  error_message?: string;
  progress?: number;
  bytes_per_sec?: number;
  eta_sec?: number;
  selected_for_batch?: boolean;
}

export interface Tracklist {
  id: string;
  name: string;
  source: TracklistSource;
  tracks: Track[];
  created_at: string;
  updated_at?: string;
}

export interface AppSettings {
  theme: Theme;
  download_folder: string;
  /** Default mp3-320; "source" passes the yt-dlp container through unchanged. */
  output_format: OutputFormat;
  concurrent_downloads: number;
  /**
   * Where SoundDL writes its merged Rekordbox XML on export. Rekordbox reads
   * this path via Preferences → Advanced → Database → Imported Library.
   */
  rekordbox_xml_path: string;
  /**
   * Optional override for the library SOURCE. Empty / undefined = auto-detect
   * (read master.db directly via SQLCipher). Set this to a Rekordbox-exported
   * XML if direct read fails (e.g. unsupported Rekordbox 7+ key).
   */
  rekordbox_library_path?: string;
  /** Ordered list of platforms the matcher will consult in parallel. */
  enabled_sources: SourcePlatform[];
  /** Auto-pick aggressiveness. */
  match_strictness: MatchStrictness;
  ytdlp_path?: string;
  ffmpeg_path?: string;
}

export interface ImportedTracklist {
  source: TracklistSource;
  name: string;
  tracks: Omit<Track, "id" | "status">[];
  skipped: number;
}

export interface ExportSummary {
  xml_path: string;
  tracks_exported: number;
  tracklists_exported: number;
}

// ───────── Rekordbox ─────────

export interface RekordboxPathInfo {
  config_dir: string;
  default_xml_path: string;
  existing_xml_path?: string | null;
  installed: boolean;
}

export type RbPlaylistNode =
  | { type: "folder"; name: string; children: RbPlaylistNode[] }
  | { type: "playlist"; name: string; track_keys: string[] };

export interface RbTrackXml {
  track_id: string;
  title: string;
  artist: string;
  album?: string;
  duration_sec?: number;
  bpm?: number;
  musical_key?: string;
  absolute_path: string;
}

export interface RbLibrary {
  tracks: RbTrackXml[];
  root: RbPlaylistNode;
}
