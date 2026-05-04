// CSV / TXT parsers for tracklist imports.
//
// We auto-detect Exportify's well-known schema first (most common case for
// SoundDL users), then fall back to a generic CSV header heuristic supporting
// other tools (Chosic, TuneMyMusic, Soundiiz, etc), then to a "Artist - Title"
// per-line text fallback.

import Papa from "papaparse";
import type { Track, TracklistSource } from "./types";

export type ImportResult = {
  source: TracklistSource;
  tracks: Array<Omit<Track, "id" | "status">>;
  skipped: number;
  warnings: string[];
};

const EXPORTIFY_REQUIRED = ["Track Name", "Artist Name(s)"];

const HEADER_SYNONYMS = {
  title: ["title", "name", "track", "song", "track name"],
  artist: ["artist", "artists", "artist(s)", "artist name(s)", "artist name"],
  album: ["album", "album name"],
  duration: ["duration", "duration (ms)", "duration_ms", "length", "time"],
  url: ["spotify url", "url", "link", "spotify track id", "track id"],
  bpm: ["bpm", "tempo"],
  key: ["key", "musical key", "camelot"],
};

function normHeader(h: string) {
  return h.trim().toLowerCase();
}

function pickColumn(headers: string[], synonyms: string[]): string | null {
  const norm = headers.map(normHeader);
  for (const syn of synonyms) {
    const i = norm.indexOf(syn);
    if (i !== -1) return headers[i];
  }
  return null;
}

function isExportifyRow(headers: string[]): boolean {
  return EXPORTIFY_REQUIRED.every((h) => headers.includes(h));
}

function parseDurationMs(raw: unknown): number | undefined {
  if (raw == null) return undefined;
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) return Math.round(n / 1000);
  return undefined;
}

function parseDurationFlexible(raw: unknown): number | undefined {
  if (raw == null) return undefined;
  const s = String(raw).trim();
  // mm:ss or hh:mm:ss
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(s)) {
    const parts = s.split(":").map(Number);
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  const n = Number(s);
  if (Number.isFinite(n) && n > 0) return n > 1000 ? Math.round(n / 1000) : Math.round(n);
  return undefined;
}

function takeFirstArtist(raw: unknown): string {
  if (raw == null) return "";
  const s = String(raw).trim();
  // Exportify joins multi-artist with ", " — first one is the primary
  return s.split(/,\s*/)[0]?.trim() ?? "";
}

export function parseExportifyCsv(text: string): ImportResult {
  const out = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
  const tracks: ImportResult["tracks"] = [];
  let skipped = 0;
  for (const row of out.data) {
    const title = (row["Track Name"] ?? "").trim();
    const artist = takeFirstArtist(row["Artist Name(s)"]);
    if (!title || !artist) {
      skipped += 1;
      continue;
    }
    tracks.push({
      title,
      artist,
      album: (row["Album Name"] ?? "").trim() || undefined,
      duration_sec: parseDurationMs(row["Duration (ms)"]),
      spotify_url: (row["Spotify URL"] ?? row["Track URI"] ?? "").trim() || undefined,
    });
  }
  return { source: "exportify-csv", tracks, skipped, warnings: papaWarnings(out.errors) };
}

export function parseGenericCsv(text: string): ImportResult {
  const out = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
  const headers = out.meta.fields ?? [];
  const titleCol = pickColumn(headers, HEADER_SYNONYMS.title);
  const artistCol = pickColumn(headers, HEADER_SYNONYMS.artist);
  const albumCol = pickColumn(headers, HEADER_SYNONYMS.album);
  const durationCol = pickColumn(headers, HEADER_SYNONYMS.duration);
  const urlCol = pickColumn(headers, HEADER_SYNONYMS.url);
  const bpmCol = pickColumn(headers, HEADER_SYNONYMS.bpm);
  const keyCol = pickColumn(headers, HEADER_SYNONYMS.key);

  if (!titleCol || !artistCol) {
    return {
      source: "generic-csv",
      tracks: [],
      skipped: out.data.length,
      warnings: [
        `Could not find title and artist columns. Headers seen: ${headers.join(", ")}`,
      ],
    };
  }

  const tracks: ImportResult["tracks"] = [];
  let skipped = 0;
  for (const row of out.data) {
    const title = (row[titleCol] ?? "").trim();
    const artist = takeFirstArtist(row[artistCol]);
    if (!title || !artist) {
      skipped += 1;
      continue;
    }
    const bpm = bpmCol ? Number(row[bpmCol]) : undefined;
    tracks.push({
      title,
      artist,
      album: albumCol ? (row[albumCol] ?? "").trim() || undefined : undefined,
      duration_sec: durationCol ? parseDurationFlexible(row[durationCol]) : undefined,
      spotify_url: urlCol ? (row[urlCol] ?? "").trim() || undefined : undefined,
      bpm: Number.isFinite(bpm) ? Math.round(bpm as number) : undefined,
      musical_key: keyCol ? (row[keyCol] ?? "").trim() || undefined : undefined,
    });
  }
  return { source: "generic-csv", tracks, skipped, warnings: papaWarnings(out.errors) };
}

export function parseTxt(text: string): ImportResult {
  const lines = text.split(/\r?\n/);
  const tracks: ImportResult["tracks"] = [];
  let skipped = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    // Try common splitters: "Artist - Title", "Artist – Title", "Title — Artist"
    const m = line.match(/^(.+?)\s+[-–—]\s+(.+?)$/);
    if (m) {
      tracks.push({ artist: m[1].trim(), title: m[2].trim() });
    } else {
      skipped += 1;
    }
  }
  return { source: "txt", tracks, skipped, warnings: [] };
}

export function detectAndParse(text: string): ImportResult {
  const sniffed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    preview: 1,
  });
  const headers = sniffed.meta.fields ?? [];
  if (headers.length >= 2) {
    if (isExportifyRow(headers)) {
      return parseExportifyCsv(text);
    }
    return parseGenericCsv(text);
  }
  return parseTxt(text);
}

function papaWarnings(errs: Papa.ParseError[]): string[] {
  return errs.slice(0, 3).map((e) => `${e.type}/${e.code}: ${e.message}`);
}
