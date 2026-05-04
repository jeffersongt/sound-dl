import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ListChecks, FolderOpen } from "lucide-react";
import type { Track, Tracklist } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Artwork } from "@/components/ui/Artwork";
import { TrackTable } from "./TrackTable";
import { EmptyTracklist } from "./EmptyState";
import { StatusDot } from "@/components/ui/StatusPill";
import { formatLongDuration, formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type Filter = "all" | "not_downloaded" | "issues";

export function TracklistView({
  tracklist,
  onAddTrack,
  onImport,
  onStartDownload,
  onQueueSelected,
  onRevealDownloads,
  onToggleSelect,
  onUpdateTrack,
  onRemoveTrack,
  onReviewMatch,
  onRename,
}: {
  tracklist: Tracklist;
  onAddTrack: () => void;
  onImport: () => void;
  onStartDownload: () => void;
  onQueueSelected: () => void;
  onRevealDownloads?: () => void;
  onToggleSelect?: (id: string) => void;
  onUpdateTrack?: (id: string, patch: Partial<Track>) => void;
  onRemoveTrack?: (id: string) => void;
  onReviewMatch?: (id: string) => void;
  onRename?: (name: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(tracklist.name);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftTitle(tracklist.name);
  }, [tracklist.id, tracklist.name]);

  useEffect(() => {
    if (editingTitle) titleRef.current?.select();
  }, [editingTitle]);

  const counts = useMemo(() => {
    const ready = tracklist.tracks.filter((t) => t.status === "ready").length;
    const downloading = tracklist.tracks.filter(
      (t) => t.status === "downloading" || t.status === "matching" || t.status === "converting"
    ).length;
    const queued = tracklist.tracks.filter((t) => t.status === "queued").length;
    const issues = tracklist.tracks.filter(
      (t) => t.status === "low_match" || t.status === "no_match" || t.status === "error"
    ).length;
    const done = tracklist.tracks.filter((t) => t.status === "done").length;
    const totalDur = tracklist.tracks.reduce((acc, t) => acc + (t.duration_sec ?? 0), 0);
    const bpms = tracklist.tracks.map((t) => t.bpm).filter((b): b is number => !!b);
    const avgBpm = bpms.length > 0 ? Math.round(bpms.reduce((a, b) => a + b, 0) / bpms.length) : null;
    return { ready, downloading, queued, issues, done, totalDur, avgBpm };
  }, [tracklist.tracks]);

  const filtered = useMemo(() => {
    switch (filter) {
      case "not_downloaded":
        return tracklist.tracks.filter((t) => t.status !== "done");
      case "issues":
        return tracklist.tracks.filter(
          (t) => t.status === "low_match" || t.status === "no_match" || t.status === "error"
        );
      default:
        return tracklist.tracks;
    }
  }, [tracklist.tracks, filter]);

  const total = tracklist.tracks.length;
  const updatedLabel = formatRelativeTime(tracklist.updated_at ?? tracklist.created_at);
  const allSelected =
    tracklist.tracks.length > 0 && tracklist.tracks.every((t) => t.selected_for_batch);
  const noneSelected = tracklist.tracks.every((t) => !t.selected_for_batch);

  const commitTitle = () => {
    if (draftTitle.trim() && draftTitle !== tracklist.name) {
      onRename?.(draftTitle);
    } else {
      setDraftTitle(tracklist.name);
    }
    setEditingTitle(false);
  };

  const toggleAll = () => {
    const target = !allSelected;
    tracklist.tracks.forEach((t) => {
      if (t.selected_for_batch !== target)
        onUpdateTrack?.(t.id, { selected_for_batch: target });
    });
  };

  return (
    <section className="flex-1 min-w-0 flex flex-col bg-bg">
      <header className="px-6 pt-5 pb-4 border-b border-line-subtle">
        <div className="flex items-start gap-5">
          <Artwork
            seed={tracklist.id + tracklist.name}
            size={80}
            rounded="rounded-lg"
            className="shadow-raised shrink-0"
          />
          <div className="flex-1 min-w-0 pt-0.5">
            {editingTitle ? (
              <input
                ref={titleRef}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitTitle();
                  if (e.key === "Escape") {
                    setDraftTitle(tracklist.name);
                    setEditingTitle(false);
                  }
                }}
                className="text-2xl font-bold text-text bg-bg-subtle border border-accent/40 rounded px-2 py-0.5 leading-tight w-full max-w-lg focus-ring"
              />
            ) : (
              <h1
                onDoubleClick={() => onRename && setEditingTitle(true)}
                className="text-2xl font-bold text-text truncate leading-tight cursor-text"
                title={onRename ? "Double-click to rename" : undefined}
              >
                {tracklist.name}
              </h1>
            )}
            <div className="mt-1.5 flex items-center gap-2 text-2xs tracking-wider text-text-muted font-mono">
              <span>{total} tracks</span>
              <span className="text-text-faint">·</span>
              <span>{formatLongDuration(counts.totalDur)}</span>
              {counts.avgBpm && (
                <>
                  <span className="text-text-faint">·</span>
                  <span>avg {counts.avgBpm} BPM</span>
                </>
              )}
              <span className="text-text-faint">·</span>
              <span>updated {updatedLabel}</span>
            </div>
            <div className="mt-3 flex items-center gap-2 flex-wrap">
              <Button variant="primary" size="sm" onClick={onStartDownload} disabled={total === 0}>
                <Download className="h-3 w-3" />
                Download all
              </Button>
              <Button variant="secondary" size="sm" onClick={onQueueSelected} disabled={noneSelected}>
                <ListChecks className="h-3 w-3" />
                Download selected
              </Button>
              {counts.done > 0 && onRevealDownloads && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onRevealDownloads}
                  title="Open the download folder — drag tracks from Finder into Rekordbox playlists directly"
                >
                  <FolderOpen className="h-3 w-3" />
                  Reveal in Finder
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Stat label="Ready" value={counts.ready} status="ready" />
            <Sep />
            <Stat label="Downloading" value={counts.downloading} status="downloading" />
            <Sep />
            <Stat label="Queued" value={counts.queued} status="queued" />
            <Sep />
            <Stat label="Issues" value={counts.issues} status="no_match" />
          </div>
          <div className="flex items-center gap-1">
            <FilterTab active={filter === "all"} onClick={() => setFilter("all")}>
              All
            </FilterTab>
            <FilterTab active={filter === "not_downloaded"} onClick={() => setFilter("not_downloaded")}>
              Not downloaded
            </FilterTab>
            <FilterTab active={filter === "issues"} onClick={() => setFilter("issues")}>
              Issues
            </FilterTab>
          </div>
        </div>
      </header>

      {total === 0 ? (
        <EmptyTracklist name={tracklist.name} onAddTrack={onAddTrack} onImport={onImport} />
      ) : (
        <TrackTable
          tracks={filtered}
          allSelected={allSelected}
          onToggleAll={toggleAll}
          onToggleSelect={onToggleSelect}
          onUpdateTrack={onUpdateTrack}
          onRemoveTrack={onRemoveTrack}
          onReviewMatch={onReviewMatch}
          onAddTrack={onAddTrack}
        />
      )}
    </section>
  );
}

function Stat({
  label,
  value,
  status,
}: {
  label: string;
  value: number;
  status: "ready" | "downloading" | "queued" | "no_match";
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <StatusDot status={status as any} />
      <span className="text-2xs tracking-widest uppercase text-text-muted">{label}</span>
      <span className="text-sm font-mono text-text font-semibold">{value}</span>
    </div>
  );
}

function Sep() {
  return <span className="text-text-faint">·</span>;
}

function FilterTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "h-7 px-2.5 rounded-md text-xs font-medium transition-colors focus-ring",
        active ? "bg-surface-raised text-text" : "text-text-muted hover:text-text"
      )}
    >
      {children}
    </button>
  );
}
