import { create } from "zustand";
import type { Track, Tracklist, TracklistSource } from "@/lib/types";
import { newId } from "@/lib/ids";
import { createStore } from "@/lib/storage";

const KEY = "tracklists";
const persistent = createStore("sounddl.tracklists.json");

interface TracklistsState {
  tracklists: Tracklist[];
  selectedId: string | null;
  hydrated: boolean;

  hydrate: () => Promise<void>;
  selectTracklist: (id: string | null) => void;

  createTracklist: (input: { name: string; source?: TracklistSource }) => Tracklist;
  renameTracklist: (id: string, name: string) => void;
  deleteTracklist: (id: string) => void;
  resetAll: () => void;

  addTrack: (
    tracklistId: string,
    track: Partial<Track> & Pick<Track, "artist" | "title">
  ) => Track;
  updateTrack: (tracklistId: string, trackId: string, patch: Partial<Track>) => void;
  removeTrack: (tracklistId: string, trackId: string) => void;
  toggleSelectTrack: (tracklistId: string, trackId: string) => void;

  importTracklist: (
    name: string,
    source: TracklistSource,
    tracks: Array<Omit<Track, "id" | "status">>
  ) => Tracklist;

  // Bulk update by track_id — used by Tauri event handlers without needing
  // the parent tracklist id (the id is unique app-wide).
  patchTrackById: (trackId: string, patch: Partial<Track>) => void;
}

const persist = (tls: Tracklist[]) => {
  void persistent.set(KEY, tls);
};

const newTrack = (over: Partial<Track> & Pick<Track, "artist" | "title">): Track => ({
  id: newId(),
  status: "queued",
  selected_for_batch: true,
  ...over,
});

export const useTracklistsStore = create<TracklistsState>((set, get) => ({
  tracklists: [],
  selectedId: null,
  hydrated: false,

  hydrate: async () => {
    const stored = await persistent.get<Tracklist[]>(KEY);
    const tls = Array.isArray(stored) ? stored : [];
    set({
      tracklists: tls,
      selectedId: tls[0]?.id ?? null,
      hydrated: true,
    });
  },

  selectTracklist: (id) => set({ selectedId: id }),

  createTracklist: ({ name, source = "manual" }) => {
    const tl: Tracklist = {
      id: newId(),
      name: name.trim() || "Untitled tracklist",
      source,
      tracks: [],
      created_at: new Date().toISOString(),
    };
    set((state) => {
      const next = [tl, ...state.tracklists];
      persist(next);
      return { tracklists: next, selectedId: tl.id };
    });
    return tl;
  },

  renameTracklist: (id, name) => {
    set((state) => {
      const next = state.tracklists.map((tl) =>
        tl.id === id ? { ...tl, name: name.trim() || tl.name } : tl
      );
      persist(next);
      return { tracklists: next };
    });
  },

  deleteTracklist: (id) => {
    set((state) => {
      const next = state.tracklists.filter((tl) => tl.id !== id);
      persist(next);
      const sel = state.selectedId === id ? next[0]?.id ?? null : state.selectedId;
      return { tracklists: next, selectedId: sel };
    });
  },

  resetAll: () => {
    set({ tracklists: [], selectedId: null });
    void persistent.set(KEY, []);
  },

  addTrack: (tracklistId, partial) => {
    const t = newTrack(partial);
    set((state) => {
      const next = state.tracklists.map((tl) =>
        tl.id === tracklistId
          ? { ...tl, tracks: [...tl.tracks, t], updated_at: new Date().toISOString() }
          : tl
      );
      persist(next);
      return { tracklists: next };
    });
    return t;
  },

  updateTrack: (tracklistId, trackId, patch) => {
    set((state) => {
      const next = state.tracklists.map((tl) =>
        tl.id === tracklistId
          ? {
              ...tl,
              tracks: tl.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
              updated_at: new Date().toISOString(),
            }
          : tl
      );
      persist(next);
      return { tracklists: next };
    });
  },

  removeTrack: (tracklistId, trackId) => {
    set((state) => {
      const next = state.tracklists.map((tl) =>
        tl.id === tracklistId
          ? { ...tl, tracks: tl.tracks.filter((t) => t.id !== trackId) }
          : tl
      );
      persist(next);
      return { tracklists: next };
    });
  },

  toggleSelectTrack: (tracklistId, trackId) => {
    const { updateTrack } = get();
    const tl = get().tracklists.find((t) => t.id === tracklistId);
    const trk = tl?.tracks.find((t) => t.id === trackId);
    if (!trk) return;
    updateTrack(tracklistId, trackId, { selected_for_batch: !trk.selected_for_batch });
  },

  patchTrackById: (trackId, patch) => {
    set((state) => {
      let touched = false;
      const next = state.tracklists.map((tl) => {
        if (!tl.tracks.some((t) => t.id === trackId)) return tl;
        touched = true;
        return {
          ...tl,
          tracks: tl.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
        };
      });
      if (!touched) return {};
      persist(next);
      return { tracklists: next };
    });
  },

  importTracklist: (name, source, tracks) => {
    const tl: Tracklist = {
      id: newId(),
      name: name.trim() || "Imported tracklist",
      source,
      tracks: tracks.map((t) => newTrack(t)),
      created_at: new Date().toISOString(),
    };
    set((state) => {
      const next = [tl, ...state.tracklists];
      persist(next);
      return { tracklists: next, selectedId: tl.id };
    });
    return tl;
  },
}));
