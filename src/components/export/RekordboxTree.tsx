import { useEffect, useRef, useState } from "react";
import {
  Folder,
  FolderOpen,
  ListMusic,
  ChevronRight,
  ChevronDown,
  Plus,
  Pencil,
  Trash2,
  X,
  FolderPlus,
} from "lucide-react";
import type { RbPlaylistNode } from "@/lib/types";
import {
  useExportStore,
  pathOf,
  playlistMembershipCount,
} from "@/stores/export";
import { useTracklistsStore } from "@/stores/tracklists";
import { log } from "@/lib/logger";
import { cn } from "@/lib/utils";

const DRAG_TRACK = "application/x-sounddl-track";
const DRAG_MULTI = "application/x-sounddl-tracks";

function readDraggedIds(dt: DataTransfer): string[] {
  // Multi-select first — JSON array.
  const multi = dt.getData(DRAG_MULTI);
  if (multi) {
    try {
      const parsed = JSON.parse(multi);
      if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
        return parsed;
      }
    } catch {
      /* fall through to single */
    }
  }
  const single = dt.getData(DRAG_TRACK) || dt.getData("text/plain");
  return single ? [single] : [];
}

export function RekordboxTree() {
  const tree = useExportStore((s) => s.tree);
  const addFolder = useExportStore((s) => s.addFolder);
  const addPlaylist = useExportStore((s) => s.addPlaylist);

  const counts = playlistMembershipCount(tree);
  const [creating, setCreating] = useState<null | "folder" | "playlist">(null);

  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <NodeRow node={tree} path="" depth={0} counts={counts} loginRoot />
      <div className="mt-2 pl-7">
        {creating ? (
          <InlineNameInput
            placeholder={creating === "folder" ? "Folder name" : "Playlist name"}
            onSubmit={(name) => {
              if (creating === "folder") addFolder("", name);
              else addPlaylist("", name);
              setCreating(null);
            }}
            onCancel={() => setCreating(null)}
          />
        ) : (
          <div className="flex gap-2">
            <button
              onClick={() => setCreating("folder")}
              className="inline-flex items-center gap-1 text-2xs tracking-widest uppercase text-text-faint hover:text-accent focus-ring rounded"
            >
              <FolderPlus className="h-3 w-3" />
              New folder
            </button>
            <button
              onClick={() => setCreating("playlist")}
              className="inline-flex items-center gap-1 text-2xs tracking-widest uppercase text-text-faint hover:text-accent focus-ring rounded"
            >
              <Plus className="h-3 w-3" />
              New playlist
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function InlineNameInput({
  placeholder,
  initial,
  onSubmit,
  onCancel,
}: {
  placeholder: string;
  initial?: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial ?? "");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const commit = () => {
    const trimmed = value.trim();
    if (!trimmed) onCancel();
    else onSubmit(trimmed);
  };

  return (
    <input
      ref={ref}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") onCancel();
      }}
      placeholder={placeholder}
      className="h-7 w-64 rounded-md bg-bg-subtle border border-accent/40 px-2 text-sm text-text placeholder:text-text-faint focus-ring"
    />
  );
}

function NodeRow({
  node,
  path,
  depth,
  counts,
  loginRoot,
}: {
  node: RbPlaylistNode;
  path: string;
  depth: number;
  counts: Map<string, number>;
  loginRoot?: boolean;
}) {
  const isExpanded = useExportStore((s) => (path === "" ? true : s.isExpanded(path)));
  const toggle = useExportStore((s) => s.toggle);
  const renameNode = useExportStore((s) => s.renameNode);
  const deleteNode = useExportStore((s) => s.deleteNode);
  const addFolder = useExportStore((s) => s.addFolder);
  const addPlaylist = useExportStore((s) => s.addPlaylist);
  const addTrack = useExportStore((s) => s.addTrackToPlaylist);
  const removeTrack = useExportStore((s) => s.removeTrackFromPlaylist);

  const [dropping, setDropping] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [creating, setCreating] = useState<null | "folder" | "playlist">(null);

  const isFolder = node.type === "folder";
  const indent = { paddingLeft: `${depth * 14}px` };

  const onDragOver = (e: React.DragEvent) => {
    if (!isFolder && node.type !== "playlist") return;
    // Always preventDefault when a drag is over a valid target — some Tauri
    // builds strip the custom MIME so we can't rely on includes(DRAG_TRACK).
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setDropping(true);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropping(false);
    const ids = readDraggedIds(e.dataTransfer);
    log.debug("[drop]", {
      path,
      type: node.type,
      ids,
      count: ids.length,
      types: Array.from(e.dataTransfer.types),
    });
    if (ids.length === 0) return;
    if (node.type === "playlist") {
      for (const id of ids) addTrack(path, id);
    } else if (node.type === "folder") {
      // Drop on a folder spawns the inline "new playlist" input pre-bound to
      // receive the dragged batch on commit.
      setCreating("playlist");
      pendingDropRef.current = ids;
    }
  };

  const pendingDropRef = useRef<string[] | null>(null);

  return (
    <div>
      <div
        style={indent}
        onDragOver={onDragOver}
        onDragLeave={() => setDropping(false)}
        onDrop={onDrop}
        className={cn(
          "group flex items-center gap-1.5 h-7 rounded-md px-1.5 text-sm transition-colors",
          dropping ? "bg-accent-subtle ring-1 ring-accent" : "hover:bg-surface-raised/40"
        )}
      >
        {isFolder || node.type === "playlist" ? (
          <button
            onClick={() => path !== "" && toggle(path)}
            className="text-text-faint hover:text-text"
            disabled={path === ""}
            aria-label={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          </button>
        ) : (
          <span className="w-3" />
        )}
        {isFolder ? (
          isExpanded ? (
            <FolderOpen className="h-3.5 w-3.5 text-accent" />
          ) : (
            <Folder className="h-3.5 w-3.5 text-text-muted" />
          )
        ) : (
          <ListMusic className="h-3.5 w-3.5 text-text-muted" />
        )}
        {renaming && !loginRoot ? (
          <InlineNameInput
            initial={node.name}
            placeholder="Rename"
            onSubmit={(name) => {
              renameNode(path, name);
              setRenaming(false);
            }}
            onCancel={() => setRenaming(false)}
          />
        ) : (
          <>
            <span
              className="text-text font-medium truncate cursor-text"
              onDoubleClick={() => !loginRoot && setRenaming(true)}
              title={loginRoot ? undefined : "Double-click to rename"}
            >
              {loginRoot ? "Library root" : node.name}
            </span>
            {node.type === "playlist" && (
              <span className="text-2xs font-mono text-text-faint">({node.track_keys.length})</span>
            )}
          </>
        )}
        <div className="ml-auto opacity-0 group-hover:opacity-100 flex items-center gap-0.5">
          {isFolder && (
            <>
              <button
                onClick={() => setCreating("folder")}
                className="p-1 rounded text-text-faint hover:text-accent hover:bg-surface-raised"
                title="New sub-folder"
                aria-label="New folder"
              >
                <FolderPlus className="h-2.5 w-2.5" />
              </button>
              <button
                onClick={() => setCreating("playlist")}
                className="p-1 rounded text-text-faint hover:text-accent hover:bg-surface-raised"
                title="New playlist in this folder"
                aria-label="New playlist"
              >
                <Plus className="h-2.5 w-2.5" />
              </button>
            </>
          )}
          {!loginRoot && (
            <>
              <button
                onClick={() => setRenaming(true)}
                className="p-1 rounded text-text-faint hover:text-text hover:bg-surface-raised"
                title="Rename"
                aria-label="Rename"
              >
                <Pencil className="h-2.5 w-2.5" />
              </button>
              <button
                onClick={() => {
                  if (confirm(`Delete "${node.name}"?`)) deleteNode(path);
                }}
                className="p-1 rounded text-text-faint hover:text-danger hover:bg-danger-bg"
                title="Delete"
                aria-label="Delete"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {creating && isFolder && (
        <div style={{ paddingLeft: `${(depth + 1) * 14 + 18}px` }} className="py-1">
          <InlineNameInput
            placeholder={creating === "folder" ? "Folder name" : "Playlist name"}
            onSubmit={(name) => {
              if (creating === "folder") {
                addFolder(path, name);
              } else {
                addPlaylist(path, name);
                // If tracks were dragged here, append them all to the new playlist.
                if (pendingDropRef.current && node.type === "folder") {
                  const newPath = pathOf(path, node.children.length);
                  for (const id of pendingDropRef.current) {
                    addTrack(newPath, id);
                  }
                  pendingDropRef.current = null;
                }
              }
              setCreating(null);
            }}
            onCancel={() => {
              pendingDropRef.current = null;
              setCreating(null);
            }}
          />
        </div>
      )}

      {isFolder && isExpanded && (
        <div>
          {node.children.length === 0 && !creating && (
            <div
              style={{ paddingLeft: `${(depth + 1) * 14 + 18}px` }}
              className="text-2xs text-text-faint italic py-1"
            >
              empty — drag a track here, or use the + buttons
            </div>
          )}
          {node.children.map((child, i) => (
            <NodeRow
              key={i}
              node={child}
              path={pathOf(path, i)}
              depth={depth + 1}
              counts={counts}
            />
          ))}
        </div>
      )}

      {node.type === "playlist" && isExpanded && node.track_keys.length > 0 && (
        <div style={{ paddingLeft: `${(depth + 1) * 14 + 18}px` }} className="space-y-0.5 mt-0.5">
          {node.track_keys.map((trackId) => (
            <PlaylistTrack
              key={trackId}
              trackId={trackId}
              onRemove={() => removeTrack(path, trackId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function PlaylistTrack({ trackId, onRemove }: { trackId: string; onRemove: () => void }) {
  const track = useTrackById(trackId);
  return (
    <div className="group flex items-center gap-2 text-2xs text-text-muted py-0.5 hover:text-text">
      <span className="w-2 h-2 rounded-full bg-accent/40 shrink-0" />
      <span className="truncate flex-1 min-w-0">
        {track ? `${track.title} — ${track.artist}` : `track ${trackId.slice(0, 8)}…`}
      </span>
      <button
        onClick={onRemove}
        className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-danger-bg hover:text-danger"
        title="Remove from playlist"
      >
        <X className="h-2.5 w-2.5" />
      </button>
    </div>
  );
}

/**
 * Resolve a track ID to a display row by consulting both:
 * 1. The user's downloaded SoundDL tracks (UUIDs) — for tracks just downloaded
 * 2. The Rekordbox library track index (numeric IDs) — for tracks already in
 *    Rekordbox playlists like "remix all style"
 */
function useTrackById(trackId: string): { title: string; artist: string } | null {
  const tracklists = useTracklistsStore((s) => s.tracklists);
  const rekordboxTracks = useExportStore((s) => s.rekordboxTracks);

  for (const tl of tracklists) {
    const t = tl.tracks.find((tr) => tr.id === trackId);
    if (t) return { title: t.title, artist: t.artist };
  }
  const rb = rekordboxTracks[trackId];
  if (rb) return { title: rb.title, artist: rb.artist };
  return null;
}
