// Typed wrappers around Tauri commands and events. Falls back gracefully
// outside Tauri (browser dev mode) so the UI can render and no-op safely.

import type {
  ImportedTracklist,
  MatchStrictness,
  OutputFormat,
  RbLibrary,
  RbPlaylistNode,
  RekordboxPathInfo,
  SourceMatch,
  SourcePlatform,
} from "./types";

const isTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function invokeT<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) throw new Error("not in Tauri runtime");
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export interface CommandError {
  kind: string;
  message: string;
}

function asError(e: unknown): CommandError {
  if (typeof e === "object" && e !== null && "kind" in e && "message" in e) {
    return e as CommandError;
  }
  return { kind: "other", message: String(e) };
}

export interface DownloadRequest {
  track_id: string;
  artist: string;
  title: string;
  album?: string;
  duration_sec?: number;
  tracklist_name: string;
}

export interface DownloadConfig {
  download_folder: string;
  output_format: OutputFormat;
  concurrent: number;
  enabled_sources: SourcePlatform[];
  match_strictness: MatchStrictness;
}

export interface ProgressEvent {
  track_id: string;
  stage: "matching" | "downloading" | "converting";
  percent: number;
  bytes_per_sec?: number;
  eta_sec?: number;
}

export interface StatusEvent {
  track_id: string;
  status: string;
}

export interface NeedsReviewEvent {
  track_id: string;
  candidates: SourceMatch[];
}

export interface CompleteEvent {
  track_id: string;
  file_path: string;
}

export interface ErrorEvent {
  track_id: string;
  message: string;
}

export interface LogEvent {
  track_id: string;
  level: "INFO" | "OK" | "WARN" | "ERROR";
  line: string;
}

export interface RbTrack {
  track_id: string;
  title: string;
  artist: string;
  album?: string;
  duration_sec?: number;
  bpm?: number;
  musical_key?: string;
  absolute_path: string;
}

export interface RbTracklist {
  name: string;
  track_ids: string[];
}

export interface RbCollection {
  tracks: RbTrack[];
  tracklists: RbTracklist[];
  /** Optional nested tree; when set it overrides `tracklists` for export. */
  tree?: RbPlaylistNode | null;
}

export interface ExportSummary {
  xml_path: string;
  tracks_exported: number;
  tracklists_exported: number;
}

export const tauri = {
  isAvailable: isTauri,

  async importSpotifyUrl(url: string): Promise<ImportedTracklist> {
    try {
      const wire = await invokeT<{
        name: string;
        source: string;
        tracks: Array<{
          title: string;
          artist: string;
          album: string | null;
          duration_sec: number | null;
          spotify_url: string | null;
        }>;
      }>("import_spotify_url", { url });
      return {
        source: "spotify-url",
        name: wire.name,
        tracks: wire.tracks.map((t) => ({
          title: t.title,
          artist: t.artist,
          album: t.album ?? undefined,
          duration_sec: t.duration_sec ?? undefined,
          spotify_url: t.spotify_url ?? undefined,
        })),
        skipped: 0,
      };
    } catch (e) {
      throw asError(e);
    }
  },

  async enqueueDownload(req: DownloadRequest, cfg: DownloadConfig): Promise<void> {
    return invokeT("enqueue_download", { req, cfg });
  },

  async selectMatch(
    trackId: string,
    sourceId: string,
    req: DownloadRequest,
    cfg: DownloadConfig
  ): Promise<void> {
    return invokeT("select_match", { trackId, sourceId, req, cfg });
  },

  async detectRekordboxPath(): Promise<RekordboxPathInfo | null> {
    if (!isTauri()) return null;
    const r = await invokeT<RekordboxPathInfo | null>("detect_rekordbox_path");
    return r ?? null;
  },

  async readRekordboxMasterDb(path?: string): Promise<RbLibrary | null> {
    return invokeT("read_rekordbox_master_db", { path: path ?? null });
  },

  /**
   * Reveal a path in the host file manager (Finder on macOS, Explorer on
   * Windows, default file manager on Linux). Expands `~` to the user's home,
   * opens the parent folder with the file selected if it's a file, or opens
   * the folder directly. Throws an AppError when the path doesn't exist.
   */
  async revealPath(path: string): Promise<void> {
    if (!isTauri()) return;
    return invokeT("reveal_path", { path });
  },

  async readRekordboxXml(path: string): Promise<RbLibrary | null> {
    if (!isTauri()) return null;
    const r = await invokeT<RbLibrary | null>("read_rekordbox_xml", { path });
    return r ?? null;
  },

  async listenAll(handlers: {
    onProgress?: (e: ProgressEvent) => void;
    onStatus?: (e: StatusEvent) => void;
    onNeedsReview?: (e: NeedsReviewEvent) => void;
    onComplete?: (e: CompleteEvent) => void;
    onError?: (e: ErrorEvent) => void;
    onLog?: (e: LogEvent) => void;
  }): Promise<() => void> {
    if (!isTauri()) return () => {};
    const { listen } = await import("@tauri-apps/api/event");
    const unsubs: Array<() => void> = [];
    const sub = async (
      name: string,
      cb: ((p: any) => void) | undefined
    ): Promise<void> => {
      if (!cb) return;
      const u = await listen<any>(name, (e) => cb(e.payload));
      unsubs.push(u);
    };
    await Promise.all([
      sub("download:progress", handlers.onProgress),
      sub("download:status", handlers.onStatus),
      sub("download:needs_review", handlers.onNeedsReview),
      sub("download:complete", handlers.onComplete),
      sub("download:error", handlers.onError),
      sub("download:log", handlers.onLog),
    ]);
    return () => unsubs.forEach((u) => u());
  },

  async exportRekordboxXml(outPath: string, collection: RbCollection): Promise<ExportSummary> {
    return invokeT("export_rekordbox_xml", { outPath, collection });
  },

  async ping(): Promise<string> {
    return invokeT<string>("ping");
  },
};

export type { ImportedTracklist };
