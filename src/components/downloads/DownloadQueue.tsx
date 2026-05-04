import { useMemo, useState } from "react";
import type { Track, Tracklist } from "@/lib/types";
import { Artwork } from "@/components/ui/Artwork";
import { Activity, FileText, Pause, Download as DownloadIcon, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { clampPercent, formatBytesPerSec, formatEta, pluralize } from "@/lib/format";
import { useDownloadsStore } from "@/stores/downloads";
import { useTracklistsStore } from "@/stores/tracklists";

type Tab = "queue" | "logs";

export function DownloadQueue({
  tracklist,
  onShowExport,
}: {
  tracklist: Tracklist | null;
  onShowExport?: () => void;
}) {
  const [tab, setTab] = useState<Tab>("queue");

  const tracks = tracklist?.tracks ?? [];
  const inflight = useMemo(
    () =>
      tracks.filter(
        (t) =>
          t.status === "downloading" ||
          t.status === "matching" ||
          t.status === "converting" ||
          t.status === "queued"
      ),
    [tracks]
  );
  const completedCount = tracks.filter((t) => t.status === "done").length;
  const inflightActive = tracks.filter(
    (t) => t.status === "downloading" || t.status === "matching" || t.status === "converting"
  );
  const totalBytesPerSec = inflightActive.reduce((acc, t) => acc + (t.bytes_per_sec ?? 0), 0);
  const longestEta = inflightActive.reduce((acc, t) => Math.max(acc, t.eta_sec ?? 0), 0);
  const total = inflight.length + completedCount;
  const batchPct = total > 0 ? completedCount / total : 0;

  return (
    <aside className="w-[280px] shrink-0 border-l border-line-subtle bg-bg-subtle flex flex-col">
      <div className="px-4 pt-3 pb-2 border-b border-line-subtle flex items-center justify-between">
        <span className="text-sm font-medium text-text">Download queue</span>
        <span className="text-2xs font-mono text-text-muted">
          {inflightActive.length}/{Math.max(total, inflightActive.length)}
        </span>
      </div>

      <ReviewBanner />

      {tab === "queue" ? (
        <QueueTab
          tracklist={tracklist}
          inflight={inflight}
          completedCount={completedCount}
          batchPct={batchPct}
          totalBytesPerSec={totalBytesPerSec}
          longestEta={longestEta}
        />
      ) : (
        <LogsTab tracks={tracks} />
      )}

      <div className="border-t border-line-subtle px-2 py-2 flex items-center gap-1">
        <FooterBtn active={tab === "logs"} onClick={() => setTab(tab === "logs" ? "queue" : "logs")}>
          <FileText className="h-3 w-3" />
          Logs
        </FooterBtn>
        <FooterBtn disabled title="Pause and resume — coming soon">
          <Pause className="h-3 w-3" />
          Pause
        </FooterBtn>
        <FooterBtn onClick={onShowExport} title="Open Rekordbox export">
          <DownloadIcon className="h-3 w-3" />
          Export
        </FooterBtn>
      </div>
    </aside>
  );
}

function QueueTab({
  tracklist,
  inflight,
  completedCount,
  batchPct,
  totalBytesPerSec,
  longestEta,
}: {
  tracklist: Tracklist | null;
  inflight: Track[];
  completedCount: number;
  batchPct: number;
  totalBytesPerSec: number;
  longestEta: number;
}) {
  if (!tracklist || (inflight.length === 0 && completedCount === 0)) {
    return <QueueEmpty />;
  }

  return (
    <>
      <div className="px-3 pt-3 pb-2">
        <div className="rounded-lg border border-line bg-surface px-3 py-2.5">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-2xs tracking-widest uppercase text-text-faint truncate max-w-[180px]">
              Batch · {tracklist.name}
            </span>
            <span className="text-base font-bold text-text font-mono">
              {Math.round(batchPct * 100)}%
            </span>
          </div>
          <div className="h-1 rounded-full bg-surface-muted overflow-hidden">
            <div
              className="h-full bg-accent transition-[width] duration-500"
              style={{ width: `${Math.round(batchPct * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-2xs text-text-muted">
            <span>
              {completedCount} of {inflight.length + completedCount} ·{" "}
              {formatBytesPerSec(totalBytesPerSec)}
            </span>
            {longestEta > 0 && (
              <span className="font-mono text-text-faint">ETA {formatEta(longestEta)}</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto sdl-scroll px-2 pb-2 space-y-1">
        {inflight.map((t) => (
          <QueueItem key={t.id} track={t} />
        ))}
      </div>
    </>
  );
}

function QueueItem({ track }: { track: Track }) {
  const isActive = track.status === "downloading" || track.status === "matching" || track.status === "converting";
  const pct = clampPercent(track.progress);

  return (
    <div className="rounded-lg border border-line-subtle bg-surface px-2.5 py-2">
      <div className="flex items-center gap-2">
        <Artwork seed={track.id + track.title} size={28} rounded="rounded" />
        <div className="flex-1 min-w-0">
          <div className="text-sm text-text font-medium truncate leading-tight">{track.title}</div>
          <div className="text-2xs text-text-muted truncate">{track.artist}</div>
        </div>
        {!isActive && (
          <span className="text-2xs tracking-widest uppercase text-text-faint">
            {track.status === "queued" ? "Queued" : track.status}
          </span>
        )}
      </div>
      {isActive && (
        <>
          <div className="mt-2 h-0.5 rounded-full bg-surface-muted overflow-hidden">
            <div
              className="h-full bg-accent transition-[width] duration-300"
              style={{ width: `${Math.round(pct * 100)}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-2xs font-mono text-text-muted">
            <span>{Math.round(pct * 100)}%</span>
            <span className="text-text-faint">
              {formatBytesPerSec(track.bytes_per_sec)}
            </span>
            {track.eta_sec != null && <span className="text-text-faint">ETA {formatEta(track.eta_sec)}</span>}
          </div>
        </>
      )}
    </div>
  );
}

function LogsTab({ tracks }: { tracks: Track[] }) {
  const lines = useMemo(() => buildMockLogs(tracks), [tracks]);
  return (
    <div className="flex-1 overflow-y-auto sdl-scroll px-3 py-2 font-mono text-2xs leading-relaxed text-text-muted">
      {lines.map((l, i) => (
        <div key={i} className="flex gap-2 py-0.5">
          <span className="text-text-faint shrink-0">{l.t}</span>
          <span
            className={cn(
              "shrink-0 w-8",
              l.level === "OK" && "text-success",
              l.level === "WARN" && "text-warning",
              l.level === "INFO" && "text-text-faint"
            )}
          >
            {l.level}
          </span>
          <span className="truncate">{l.msg}</span>
        </div>
      ))}
      <div className="text-text-faint mt-1">▸ awaiting_next…</div>
    </div>
  );
}

function buildMockLogs(tracks: Track[]) {
  const out: { t: string; level: "INFO" | "OK" | "WARN"; msg: string }[] = [];
  let s = 0;
  const ts = () => {
    const sec = (s % 60).toString().padStart(2, "0");
    return `10:42:${sec}`;
  };
  for (const t of tracks.filter((t) => t.status === "done" || t.status === "downloading").slice(0, 8)) {
    out.push({ t: ts(), level: "INFO", msg: `match: "${t.title}" → youtube.com (${(0.85 + Math.random() * 0.1).toFixed(2)})` });
    s += 1;
    if (t.status === "done") {
      out.push({ t: ts(), level: "OK", msg: `written ${t.download_path ?? `~/Music/SoundDL/${t.artist} - ${t.title}.mp3`}` });
      s += 2;
    } else {
      out.push({ t: ts(), level: "INFO", msg: `downloading… ${Math.round((t.progress ?? 0) * 100)}% · ${(t.bytes_per_sec ?? 0) / 1024 / 1024 || 0} MB/s`.replace(/0 MB\/s/, "—") });
      s += 1;
    }
  }
  return out;
}

function FooterBtn({
  active,
  onClick,
  disabled,
  title,
  children,
}: {
  active?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "flex-1 inline-flex items-center justify-center gap-1.5 h-7 rounded-md text-2xs tracking-widest uppercase transition-colors focus-ring",
        active
          ? "bg-accent-subtle text-accent"
          : "text-text-faint hover:text-text hover:bg-surface-raised/60",
        disabled && "opacity-40 cursor-not-allowed hover:bg-transparent hover:text-text-faint"
      )}
    >
      {children}
    </button>
  );
}

/**
 * Sticky banner above the queue when one or more tracks need a manual match
 * pick. Clicking it surfaces the next pending review modal — even if the
 * user dismissed an earlier one. Without this, multiple needs_review events
 * silently overwrote each other in the old single-slot store.
 */
function ReviewBanner() {
  const queue = useDownloadsStore((s) => s.reviewQueue);
  const tracklists = useTracklistsStore((s) => s.tracklists);
  if (queue.length === 0) return null;

  // Show the head's title as a hint of what's next.
  const head = queue[0];
  let next: { title: string; artist: string } | null = null;
  outer: for (const tl of tracklists) {
    for (const t of tl.tracks) {
      if (t.id === head.trackId) {
        next = { title: t.title, artist: t.artist };
        break outer;
      }
    }
  }

  // The head is auto-rendered by <MatchReviewModal>. The banner stays visible
  // when the modal is closed (clearReviews) so the user can re-open by clicking.
  return (
    <button
      onClick={() => {
        // Re-trigger the modal by re-pushing the head into the queue. If the
        // head is already there (dismissed via X but not resolved) it stays
        // unchanged. This relies on enqueueReview's de-dupe.
        useDownloadsStore.getState().enqueueReview(head);
      }}
      className="w-full flex items-center gap-2 px-4 py-2 bg-warning-subtle border-b border-warning/30 text-left hover:bg-warning/10 transition-colors focus-ring"
    >
      <AlertTriangle className="h-3.5 w-3.5 text-warning shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-2xs tracking-widest uppercase text-warning font-medium">
          {pluralize(queue.length, "match")} to review
        </div>
        {next && (
          <div className="text-2xs text-text-muted truncate font-mono mt-0.5">
            Next: {next.title} — {next.artist}
          </div>
        )}
      </div>
      <span className="text-2xs font-mono text-warning">→</span>
    </button>
  );
}

function QueueEmpty() {
  return (
    <div className="flex-1 grid place-items-center px-4 py-12">
      <div className="text-center">
        <div className="mx-auto h-9 w-9 rounded-lg bg-surface-raised border border-line grid place-items-center mb-2">
          <Activity className="h-4 w-4 text-text-faint" />
        </div>
        <p className="text-xs text-text-muted">Queue is idle</p>
        <p className="text-2xs text-text-faint mt-1">Start a download to see progress here.</p>
      </div>
    </div>
  );
}
