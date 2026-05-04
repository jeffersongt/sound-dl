import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { Track } from "@/lib/types";
import { StatusPill } from "@/components/ui/StatusPill";
import { Artwork } from "@/components/ui/Artwork";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AlertTriangle, X, Check, Plus, Trash2 } from "lucide-react";

interface Props {
  tracks: Track[];
  allSelected?: boolean;
  onToggleAll?: () => void;
  onToggleSelect?: (id: string) => void;
  onUpdateTrack?: (id: string, patch: Partial<Track>) => void;
  onRemoveTrack?: (id: string) => void;
  onReviewMatch?: (id: string) => void;
  onAddTrack?: () => void;
}

const ROW_HEIGHT = 44;
const COLS =
  "grid-cols-[42px_28px_minmax(0,2.4fr)_minmax(0,1.6fr)_minmax(0,1.4fr)_56px_56px_64px_minmax(150px,200px)_28px]";

export function TrackTable({
  tracks,
  allSelected,
  onToggleAll,
  onToggleSelect,
  onUpdateTrack,
  onRemoveTrack,
  onReviewMatch,
  onAddTrack,
}: Props) {
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: tracks.length + (onAddTrack ? 1 : 0),
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div
        className={cn(
          "grid items-center gap-3 px-5 h-9 border-b border-line-subtle text-2xs tracking-widest uppercase text-text-faint",
          COLS
        )}
      >
        <span>#</span>
        <span />
        <span>Title</span>
        <span>Artist</span>
        <span>Album</span>
        <span className="text-right">BPM</span>
        <span className="text-right">Key</span>
        <span className="text-right">Dur</span>
        <span>Status</span>
        <button
          onClick={onToggleAll}
          aria-label="Toggle all"
          title={allSelected ? "Deselect all" : "Select all"}
          className={cn(
            "h-4 w-4 rounded border transition-colors grid place-items-center justify-self-center focus-ring",
            allSelected ? "bg-accent border-accent text-bg" : "border-line hover:border-line-strong"
          )}
        >
          {allSelected && <Check className="h-3 w-3" strokeWidth={3} />}
        </button>
      </div>

      <div ref={parentRef} className="flex-1 overflow-y-auto sdl-scroll">
        <div style={{ height: virtualizer.getTotalSize(), position: "relative" }} className="w-full">
          {virtualizer.getVirtualItems().map((vi) => {
            const isAddRow = vi.index === tracks.length;
            return (
              <div
                key={isAddRow ? "__add" : tracks[vi.index].id}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: vi.size,
                  transform: `translateY(${vi.start}px)`,
                }}
              >
                {isAddRow ? (
                  <AddRow onClick={onAddTrack!} />
                ) : (
                  <Row
                    index={vi.index}
                    track={tracks[vi.index]}
                    onToggleSelect={onToggleSelect}
                    onUpdateTrack={onUpdateTrack}
                    onRemoveTrack={onRemoveTrack}
                    onReviewMatch={onReviewMatch}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function AddRow({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full h-11 px-5 inline-flex items-center gap-2 text-2xs tracking-widest uppercase text-text-faint hover:text-accent hover:bg-surface-raised/30 transition-colors border-b border-line-subtle focus-ring"
    >
      <Plus className="h-3 w-3" />
      Add track
    </button>
  );
}

function Row({
  index,
  track,
  onToggleSelect,
  onUpdateTrack,
  onRemoveTrack,
  onReviewMatch,
}: {
  index: number;
  track: Track;
  onToggleSelect?: (id: string) => void;
  onUpdateTrack?: (id: string, patch: Partial<Track>) => void;
  onRemoveTrack?: (id: string) => void;
  onReviewMatch?: (id: string) => void;
}) {
  const number = (index + 1).toString().padStart(2, "0");
  const isInflight = track.status === "downloading" || track.status === "matching";
  const hasIssue = track.status === "low_match" || track.status === "no_match";
  const isEmpty = !track.title.trim() && !track.artist.trim();
  return (
    <div
      className={cn(
        "group grid items-center gap-3 px-5 h-11 border-b border-line-subtle text-sm transition-colors",
        COLS,
        isInflight ? "bg-accent-subtle/30" : "hover:bg-surface-raised/40"
      )}
    >
      <span className="text-text-faint font-mono text-2xs">{number}</span>
      <Artwork seed={track.id + track.title} size={24} rounded="rounded" />

      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <EditableCell
            value={track.title}
            placeholder="Title"
            className="text-text font-medium truncate"
            onCommit={(v) => onUpdateTrack?.(track.id, { title: v })}
            autoFocus={isEmpty}
          />
          {isInflight && <WaveformPulse />}
        </div>
        {hasIssue && (
          <div className="flex items-center gap-1 text-2xs mt-0.5">
            {track.status === "low_match" ? (
              <span className="text-warning inline-flex items-center gap-1">
                <AlertTriangle className="h-2.5 w-2.5" /> low-confidence match
              </span>
            ) : (
              <button
                onClick={() => onReviewMatch?.(track.id)}
                className="text-danger inline-flex items-center gap-1 hover:underline"
              >
                <X className="h-2.5 w-2.5" /> no match found · click to search manually
              </button>
            )}
          </div>
        )}
      </div>

      <EditableCell
        value={track.artist}
        placeholder="Artist"
        className="text-text-muted truncate"
        onCommit={(v) => onUpdateTrack?.(track.id, { artist: v })}
      />
      <EditableCell
        value={track.album ?? ""}
        placeholder="Album"
        className="text-text-subtle truncate"
        onCommit={(v) => onUpdateTrack?.(track.id, { album: v || undefined })}
      />
      <span className="text-right text-text-subtle font-mono text-xs">{track.bpm ?? "—"}</span>
      <span className="text-right text-text-subtle font-mono text-xs">{track.musical_key ?? "—"}</span>
      <span className="text-right text-text-subtle font-mono text-xs">
        {formatDuration(track.duration_sec)}
      </span>

      <div className="min-w-0 flex items-center justify-between gap-2">
        <StatusPill track={track} />
        {onRemoveTrack && (
          <button
            onClick={() => onRemoveTrack(track.id)}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded text-text-faint hover:text-danger hover:bg-danger-bg"
            aria-label="Remove track"
            title="Remove"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>

      <button
        onClick={() => onToggleSelect?.(track.id)}
        aria-label="Toggle batch selection"
        className={cn(
          "h-4 w-4 rounded border transition-colors grid place-items-center focus-ring justify-self-center",
          track.selected_for_batch
            ? "bg-accent border-accent text-bg"
            : "border-line group-hover:border-line-strong"
        )}
      >
        {track.selected_for_batch && <Check className="h-3 w-3" strokeWidth={3} />}
      </button>
    </div>
  );
}

function EditableCell({
  value,
  placeholder,
  className,
  onCommit,
  autoFocus,
}: {
  value: string;
  placeholder?: string;
  className?: string;
  onCommit: (v: string) => void;
  autoFocus?: boolean;
}) {
  const [editing, setEditing] = useState(!!autoFocus);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = () => {
    if (draft !== value) onCommit(draft.trim());
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(value);
            setEditing(false);
          }
        }}
        className={cn(
          "h-7 w-full bg-bg-subtle border border-accent/40 rounded px-1.5 text-sm focus-ring",
          className
        )}
        onClick={(e) => e.stopPropagation()}
      />
    );
  }

  return (
    <button
      onClick={() => setEditing(true)}
      className={cn(
        "min-w-0 text-left hover:text-text rounded focus-ring",
        !value && "text-text-faint italic",
        className
      )}
      title="Click to edit"
    >
      {value || placeholder || "—"}
    </button>
  );
}

function WaveformPulse() {
  return (
    <span className="inline-flex items-end gap-0.5 h-3" aria-hidden>
      {[0.4, 0.7, 1, 0.6, 0.85].map((h, i) => (
        <span
          key={i}
          className="w-0.5 bg-accent rounded-full origin-bottom animate-wave"
          style={{ height: `${h * 100}%`, animationDelay: `${i * 110}ms` }}
        />
      ))}
    </span>
  );
}
