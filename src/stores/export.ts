import { create } from "zustand";
import type { RbPlaylistNode, RbTrackXml } from "@/lib/types";

/**
 * Stable ID per node, used for React keys and drag/drop targets.
 * Tree nodes don't carry IDs in the wire format (Rekordbox XML doesn't have
 * them either), so we annotate at this layer only.
 */
export interface AnnotatedNode {
  id: string;
  source: "existing" | "user"; // "existing" = read from rekordbox.xml; "user" = added in this session
  node: RbPlaylistNode;
  expanded?: boolean;
}

let _id = 0;
const nextId = () => `n${++_id}`;

export function annotate(node: RbPlaylistNode, source: "existing" | "user" = "existing"): AnnotatedNode {
  if (node.type === "folder") {
    return {
      id: nextId(),
      source,
      expanded: true,
      node: {
        type: "folder",
        name: node.name,
        children: node.children.map((c) => annotate(c, source)).map((a) => a.node),
      },
    };
  }
  return {
    id: nextId(),
    source,
    node: { type: "playlist", name: node.name, track_keys: [...node.track_keys] },
  };
}

interface ExportState {
  tree: RbPlaylistNode;                 // root folder, always { type:"folder", name:"ROOT", children: ... }
  expanded: Record<string, boolean>;    // path-based key → expanded
  loaded: boolean;
  /**
   * Index of tracks loaded from the user's Rekordbox library (master.db /
   * imported XML). Keyed by the Rekordbox-internal track ID. Used by the tree
   * UI to resolve the long numeric track_keys we see in playlists like
   * "remix all style" into actual title/artist strings.
   */
  rekordboxTracks: Record<string, RbTrackXml>;

  setTree: (tree: RbPlaylistNode) => void;
  /** Replace the Rekordbox track index (called after a master.db / XML load). */
  setRekordboxTracks: (tracks: RbTrackXml[]) => void;
  toggle: (path: string) => void;
  isExpanded: (path: string) => boolean;
  addFolder: (path: string, name: string) => void;
  addPlaylist: (path: string, name: string) => void;
  renameNode: (path: string, name: string) => void;
  deleteNode: (path: string) => void;
  addTrackToPlaylist: (path: string, trackId: string) => void;
  removeTrackFromPlaylist: (path: string, trackId: string) => void;
  /**
   * Non-destructive sync of the auto-managed "SoundDL imports" folder against
   * the current tracklists. Adds missing playlists and missing track_keys.
   * Never removes user edits. Safe to call repeatedly (idempotent when
   * tracklists are unchanged).
   */
  syncSoundDLImports: (
    tracklists: Array<{ name: string; tracks: Array<{ id: string; status: string }> }>
  ) => void;
  reset: () => void;
}

const EMPTY_ROOT: RbPlaylistNode = { type: "folder", name: "ROOT", children: [] };

function getNode(root: RbPlaylistNode, path: string): RbPlaylistNode | null {
  if (path === "" || path === "/") return root;
  const parts = path.split("/").filter(Boolean).map((s) => parseInt(s, 10));
  let cur: RbPlaylistNode = root;
  for (const idx of parts) {
    if (cur.type !== "folder") return null;
    cur = cur.children[idx];
    if (!cur) return null;
  }
  return cur;
}

function mutateAt(
  root: RbPlaylistNode,
  path: string,
  fn: (n: RbPlaylistNode, parent: RbPlaylistNode | null, idx: number) => void
): RbPlaylistNode {
  // Returns a deep-cloned tree with the mutation applied.
  const clone = JSON.parse(JSON.stringify(root)) as RbPlaylistNode;
  if (path === "" || path === "/") {
    fn(clone, null, -1);
    return clone;
  }
  const parts = path.split("/").filter(Boolean).map((s) => parseInt(s, 10));
  let cur: RbPlaylistNode = clone;
  let parent: RbPlaylistNode | null = null;
  let idx = -1;
  for (const p of parts) {
    if (cur.type !== "folder") break;
    parent = cur;
    idx = p;
    cur = cur.children[p];
    if (!cur) break;
  }
  if (cur) fn(cur, parent, idx);
  return clone;
}

export const useExportStore = create<ExportState>((set, get) => ({
  tree: EMPTY_ROOT,
  expanded: { "": true },
  loaded: false,
  rekordboxTracks: {},

  setTree: (tree) => set({ tree, loaded: true, expanded: { "": true } }),

  setRekordboxTracks: (tracks) => {
    const idx: Record<string, RbTrackXml> = {};
    for (const t of tracks) idx[t.track_id] = t;
    set({ rekordboxTracks: idx });
  },

  toggle: (path) =>
    set((s) => ({ expanded: { ...s.expanded, [path]: !s.expanded[path] } })),

  isExpanded: (path) => !!get().expanded[path],

  addFolder: (path, name) => {
    set((s) => ({
      tree: mutateAt(s.tree, path, (n) => {
        if (n.type === "folder") {
          n.children.push({ type: "folder", name: name.trim() || "New folder", children: [] });
        }
      }),
    }));
  },

  addPlaylist: (path, name) => {
    set((s) => ({
      tree: mutateAt(s.tree, path, (n) => {
        if (n.type === "folder") {
          n.children.push({ type: "playlist", name: name.trim() || "New playlist", track_keys: [] });
        }
      }),
    }));
  },

  renameNode: (path, name) => {
    set((s) => ({
      tree: mutateAt(s.tree, path, (n) => {
        n.name = name.trim() || n.name;
      }),
    }));
  },

  deleteNode: (path) => {
    set((s) => ({
      tree: mutateAt(s.tree, path, (_n, parent, idx) => {
        if (parent && parent.type === "folder" && idx >= 0) {
          parent.children.splice(idx, 1);
        }
      }),
    }));
  },

  addTrackToPlaylist: (path, trackId) => {
    set((s) => ({
      tree: mutateAt(s.tree, path, (n) => {
        if (n.type === "playlist" && !n.track_keys.includes(trackId)) {
          n.track_keys.push(trackId);
        }
      }),
    }));
  },

  removeTrackFromPlaylist: (path, trackId) => {
    set((s) => ({
      tree: mutateAt(s.tree, path, (n) => {
        if (n.type === "playlist") {
          n.track_keys = n.track_keys.filter((k) => k !== trackId);
        }
      }),
    }));
  },

  syncSoundDLImports: (tracklists) => {
    set((s) => {
      const clone = JSON.parse(JSON.stringify(s.tree)) as RbPlaylistNode;
      if (clone.type !== "folder") return {};

      // Find or create the "SoundDL imports" folder at the root level.
      let importsFolder = clone.children.find(
        (c) => c.type === "folder" && c.name === "SoundDL imports"
      ) as Extract<RbPlaylistNode, { type: "folder" }> | undefined;

      if (!importsFolder) {
        importsFolder = { type: "folder", name: "SoundDL imports", children: [] };
        clone.children.push(importsFolder);
      }

      let mutated = false;
      for (const tl of tracklists) {
        const doneIds = tl.tracks.filter((t) => t.status === "done").map((t) => t.id);
        if (doneIds.length === 0) continue;

        let pl = importsFolder.children.find(
          (c) => c.type === "playlist" && c.name === tl.name
        ) as Extract<RbPlaylistNode, { type: "playlist" }> | undefined;
        if (!pl) {
          pl = { type: "playlist", name: tl.name, track_keys: [] };
          importsFolder.children.push(pl);
          mutated = true;
        }
        for (const id of doneIds) {
          if (!pl.track_keys.includes(id)) {
            pl.track_keys.push(id);
            mutated = true;
          }
        }
      }

      // If we just created an empty SoundDL imports folder, drop it back.
      if (importsFolder.children.length === 0) {
        clone.children = clone.children.filter((c) => c !== importsFolder);
        mutated = mutated || s.tree !== clone;
      }

      if (!mutated) return {};
      return { tree: clone, loaded: true };
    });
  },

  reset: () =>
    set({ tree: EMPTY_ROOT, loaded: false, expanded: { "": true }, rekordboxTracks: {} }),
}));

export function nodeAtPath(root: RbPlaylistNode, path: string): RbPlaylistNode | null {
  return getNode(root, path);
}

export function pathOf(parent: string, idx: number): string {
  return parent === "" ? `${idx}` : `${parent}/${idx}`;
}

/** Walk the tree and collect every track_id referenced anywhere. */
export function collectReferencedTrackIds(node: RbPlaylistNode): Set<string> {
  const s = new Set<string>();
  const walk = (n: RbPlaylistNode) => {
    if (n.type === "playlist") {
      n.track_keys.forEach((k) => s.add(k));
    } else {
      n.children.forEach(walk);
    }
  };
  walk(node);
  return s;
}

/** Count playlists per track_id for the "→ N" badge. */
export function playlistMembershipCount(node: RbPlaylistNode): Map<string, number> {
  const m = new Map<string, number>();
  const walk = (n: RbPlaylistNode) => {
    if (n.type === "playlist") {
      for (const k of n.track_keys) {
        m.set(k, (m.get(k) ?? 0) + 1);
      }
    } else {
      n.children.forEach(walk);
    }
  };
  walk(node);
  return m;
}
