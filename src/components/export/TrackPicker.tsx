import { useMemo, useState } from "react";
import { Search, Music, Check, X } from "lucide-react";
import type { Tracklist } from "@/lib/types";
import { Artwork } from "@/components/ui/Artwork";
import {
  useExportStore,
  playlistMembershipCount,
} from "@/stores/export";
import { log } from "@/lib/logger";
import { cn } from "@/lib/utils";

const DRAG_TRACK = "application/x-sounddl-track";
const DRAG_MULTI = "application/x-sounddl-tracks";

export function TrackPicker({ tracklists }: { tracklists: Tracklist[] }) {
  const tree = useExportStore((s) => s.tree);
  const counts = playlistMembershipCount(tree);

  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const downloaded = useMemo(() => {
    const all: Array<{ tracklistName: string; trackId: string; title: string; artist: string }> = [];
    for (const tl of tracklists) {
      for (const t of tl.tracks) {
        if (t.status !== "done" || !t.download_path) continue;
        all.push({
          tracklistName: tl.name,
          trackId: t.id,
          title: t.title,
          artist: t.artist,
        });
      }
    }
    const needle = q.trim().toLowerCase();
    if (!needle) return all;
    return all.filter(
      (t) =>
        t.title.toLowerCase().includes(needle) ||
        t.artist.toLowerCase().includes(needle) ||
        t.tracklistName.toLowerCase().includes(needle)
    );
  }, [tracklists, q]);

  const allChecked = downloaded.length > 0 && downloaded.every((t) => selected.has(t.trackId));
  const someChecked = selected.size > 0 && !allChecked;

  const toggle = (trackId: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  };
  const toggleAll = () => {
    if (allChecked) setSelected(new Set());
    else setSelected(new Set(downloaded.map((t) => t.trackId)));
  };
  const clearSelection = () => setSelected(new Set());

  return (
    <aside className="w-[300px] shrink-0 border-r border-line-subtle bg-bg-subtle flex flex-col h-full">
      <div className="px-3 pt-3 pb-2">
        <div className="flex items-center justify-between mb-2">
          <span className="text-2xs tracking-widest uppercase text-text-faint">
            Available · {downloaded.length}
          </span>
          {selected.size > 0 && (
            <button
              onClick={clearSelection}
              className="inline-flex items-center gap-1 text-2xs tracking-wider text-text-muted hover:text-text focus-ring rounded"
            >
              <X className="h-2.5 w-2.5" />
              Clear ({selected.size})
            </button>
          )}
        </div>
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter tracks"
            className="w-full h-7 pl-6 pr-2 rounded-md bg-surface-raised border border-line text-sm placeholder:text-text-faint focus-ring"
          />
        </div>
        {downloaded.length > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <CheckBox
              state={allChecked ? "all" : someChecked ? "some" : "none"}
              onClick={toggleAll}
            />
            <span className="text-2xs text-text-muted">
              {selected.size === 0
                ? "Click rows or check boxes to multi-select"
                : `${selected.size} selected — drag any row to drop them all`}
            </span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto sdl-scroll px-2 pb-3">
        {downloaded.length === 0 ? (
          <div className="text-center px-3 py-12">
            <Music className="h-4 w-4 text-text-faint mx-auto mb-2" />
            <div className="text-2xs text-text-muted">No downloaded tracks yet</div>
            <div className="text-2xs text-text-faint mt-1">
              Download from the library, then drag here.
            </div>
          </div>
        ) : (
          downloaded.map((t) => {
            const n = counts.get(t.trackId) ?? 0;
            const isSelected = selected.has(t.trackId);
            return (
              <div
                key={t.trackId}
                draggable
                onDragStart={(e) => {
                  // If the dragged row is part of the multi-select, ship the
                  // whole batch. Otherwise just this row.
                  const ids = isSelected && selected.size > 1
                    ? Array.from(selected)
                    : [t.trackId];
                  e.dataTransfer.setData(DRAG_TRACK, t.trackId);
                  e.dataTransfer.setData("text/plain", t.trackId);
                  e.dataTransfer.setData(DRAG_MULTI, JSON.stringify(ids));
                  e.dataTransfer.effectAllowed = "copy";
                  log.debug("[drag] start", {
                    primary: t.trackId,
                    title: t.title,
                    batch: ids.length,
                  });
                }}
                onClick={(e) => {
                  // Click anywhere on the row toggles selection (Cmd/Shift not
                  // required — this isn't a list view, every click means
                  // "include in next drag").
                  if ((e.target as HTMLElement).closest("[data-no-row-toggle]")) return;
                  toggle(t.trackId);
                }}
                className={cn(
                  "group relative flex items-center gap-2 px-2 py-1.5 rounded-md cursor-grab active:cursor-grabbing my-0.5 transition-colors",
                  isSelected
                    ? "bg-accent/15 ring-1 ring-accent"
                    : "hover:bg-surface-raised/60",
                  // Subtle left bar when track is referenced in any playlist
                  // (separate from selection state for clarity).
                  n > 0 && !isSelected && "bg-surface-raised/30"
                )}
              >
                {n > 0 && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-accent/60" />
                )}
                <CheckBox
                  state={isSelected ? "all" : "none"}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    toggle(t.trackId);
                  }}
                  data-no-row-toggle
                />
                <Artwork seed={t.trackId + t.title} size={24} rounded="rounded" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-text font-medium truncate leading-tight">
                    {t.title}
                  </div>
                  <div className="text-2xs text-text-muted truncate">{t.artist}</div>
                </div>
                {n > 0 && (
                  <span className="text-2xs font-mono tracking-wider text-accent shrink-0">
                    →&nbsp;{n}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-line-subtle px-3 py-2 text-2xs text-text-faint">
        {selected.size > 1
          ? `Drag any selected row → all ${selected.size} land on the playlist.`
          : "Drag a track onto a playlist on the right."}
      </div>
    </aside>
  );
}

function CheckBox({
  state,
  onClick,
  ...rest
}: {
  state: "none" | "some" | "all";
  onClick: (e: React.MouseEvent) => void;
  [k: string]: unknown;
}) {
  return (
    <button
      onClick={onClick}
      aria-checked={state === "all" ? "true" : state === "some" ? "mixed" : "false"}
      role="checkbox"
      className={cn(
        "h-3.5 w-3.5 rounded border transition-colors grid place-items-center shrink-0 focus-ring",
        state === "all"
          ? "bg-accent border-accent text-bg"
          : state === "some"
            ? "bg-accent/40 border-accent"
            : "border-line hover:border-line-strong"
      )}
      {...rest}
    >
      {state === "all" && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
      {state === "some" && <span className="h-0.5 w-1.5 bg-bg rounded" />}
    </button>
  );
}

export { DRAG_MULTI };
