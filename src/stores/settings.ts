import { create } from "zustand";
import type { AppSettings, OutputFormat } from "@/lib/types";
import { createStore } from "@/lib/storage";

const KEY = "settings";
const persistent = createStore("sounddl.settings.json");

const DEFAULTS: AppSettings = {
  theme: "dark",
  download_folder: "~/Music/SoundDL",
  output_format: "mp3-320",
  concurrent_downloads: 3,
  rekordbox_xml_path: "~/Library/Pioneer/rekordbox/sounddl.xml",
  enabled_sources: ["youtube", "soundcloud"],
  match_strictness: "normal",
};

interface SettingsState {
  settings: AppSettings;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  update: (patch: Partial<AppSettings>) => void;
  reset: () => void;
}

/**
 * Migrate older persisted shapes (e.g. v0.1 had `audio_quality` instead of
 * `output_format`). Returns a clean AppSettings.
 */
function migrate(stored: Record<string, unknown> | null): AppSettings {
  if (!stored) return { ...DEFAULTS };
  const merged: AppSettings = { ...DEFAULTS, ...(stored as Partial<AppSettings>) };
  if ("audio_quality" in (stored as object) && !stored.output_format) {
    merged.output_format = "mp3-320" as OutputFormat;
  }
  if (!Array.isArray(merged.enabled_sources) || merged.enabled_sources.length === 0) {
    merged.enabled_sources = ["youtube", "soundcloud"];
  } else if (!merged.enabled_sources.includes("soundcloud")) {
    // Force-include SoundCloud for users whose settings predate it. It can
    // still be disabled afterwards via Settings → Sources.
    merged.enabled_sources = [...merged.enabled_sources, "soundcloud"];
  }
  return merged;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: DEFAULTS,
  hydrated: false,

  hydrate: async () => {
    const stored = await persistent.get<Record<string, unknown>>(KEY);
    set({ settings: migrate(stored), hydrated: true });
  },

  update: (patch) => {
    set((state) => {
      const next = { ...state.settings, ...patch };
      void persistent.set(KEY, next);
      return { settings: next };
    });
  },

  reset: () => {
    set({ settings: DEFAULTS });
    void persistent.set(KEY, DEFAULTS);
  },
}));
