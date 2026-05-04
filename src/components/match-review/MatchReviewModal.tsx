import { X, ExternalLink, Youtube, Cloud, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { selectCurrentReview, useDownloadsStore } from "@/stores/downloads";
import { useTracklistsStore } from "@/stores/tracklists";
import { useSettingsStore } from "@/stores/settings";
import { tauri } from "@/lib/tauri";
import { formatDuration, pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";

export function MatchReviewModal() {
  const reviewing = useDownloadsStore(selectCurrentReview);
  const queueLength = useDownloadsStore((s) => s.reviewQueue.length);
  const advanceReview = useDownloadsStore((s) => s.advanceReview);
  const resolveReview = useDownloadsStore((s) => s.resolveReview);
  const clearReviews = useDownloadsStore((s) => s.clearReviews);
  const tracklists = useTracklistsStore((s) => s.tracklists);
  const settings = useSettingsStore((s) => s.settings);

  if (!reviewing) return null;

  const trackId = reviewing.trackId;
  let track =
    null as null | {
      artist: string;
      title: string;
      album?: string;
      duration_sec?: number;
      tracklist: string;
    };
  for (const tl of tracklists) {
    const t = tl.tracks.find((tr) => tr.id === trackId);
    if (t) {
      track = {
        artist: t.artist,
        title: t.title,
        album: t.album,
        duration_sec: t.duration_sec,
        tracklist: tl.name,
      };
      break;
    }
  }

  // Track was deleted while waiting for review — drop it and surface the next.
  if (!track) {
    advanceReview();
    return null;
  }

  // Close = hide modal but keep the queue intact (user can reopen via the queue badge).
  const close = () => clearReviews();
  const skip = () => advanceReview();

  const pick = async (sourceId: string) => {
    if (!tauri.isAvailable()) {
      resolveReview(trackId);
      return;
    }
    try {
      await tauri.selectMatch(
        trackId,
        sourceId,
        {
          track_id: trackId,
          artist: track.artist,
          title: track.title,
          album: track.album,
          duration_sec: track.duration_sec,
          tracklist_name: track.tracklist,
        },
        {
          download_folder: settings.download_folder,
          output_format: settings.output_format,
          concurrent: settings.concurrent_downloads,
          enabled_sources: ["youtube", "soundcloud"],
          match_strictness: settings.match_strictness,
        }
      );
    } finally {
      // Always advance — even on failure we drop this entry so the queue moves
      // forward. The errored track's row will surface the issue separately.
      resolveReview(trackId);
    }
  };

  const position = 1; // we always render the head, so position is always "1 of N"
  const hasMore = queueLength > 1;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={close}
    >
      <div
        className="w-[720px] max-w-[92vw] glass border border-line rounded-xl shadow-raised overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 h-12 border-b border-line-subtle">
          <div className="min-w-0">
            <div className="text-2xs tracking-widest uppercase text-text-faint flex items-center gap-2">
              Match review
              {queueLength > 1 && (
                <span className="text-accent font-mono normal-case tracking-normal">
                  {position} / {queueLength}
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold text-text leading-tight truncate">
              {track.title} <span className="text-text-muted font-normal">— {track.artist}</span>
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {hasMore && (
              <Button variant="ghost" size="sm" onClick={skip}>
                Skip
                <ChevronRight className="h-3 w-3" />
              </Button>
            )}
            <button
              onClick={close}
              className="text-text-muted hover:text-text rounded p-1 hover:bg-surface-raised"
              aria-label="Close"
              title={hasMore ? `Close — ${pluralize(queueLength - 1, "track")} still pending` : "Close"}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-2xs text-text-muted mb-3">
            We couldn't auto-pick a confident match. Choose the right one — duration{" "}
            <span className="font-mono text-text">{formatDuration(track.duration_sec)}</span>.
          </div>
          <ul className="divide-y divide-line-subtle border border-line-subtle rounded-lg bg-surface">
            {reviewing.candidates.map((c) => (
              <li key={c.source_id} className="flex items-center gap-3 px-3 py-2.5">
                {c.thumbnail_url ? (
                  <img
                    src={c.thumbnail_url}
                    alt=""
                    className="h-10 w-16 rounded object-cover bg-surface-muted"
                  />
                ) : (
                  <div className="h-10 w-16 rounded bg-surface-muted" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-text font-medium truncate">{c.title}</div>
                  <div className="text-2xs text-text-muted truncate font-mono inline-flex items-center gap-1.5">
                    <SourceBadge source={c.source} />
                    {c.artist_or_channel} · {formatDuration(c.duration_sec)}
                  </div>
                </div>
                <ConfidenceBadge score={c.score} />
                <a
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-text-faint hover:text-text"
                  title="Open source page"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <Button variant="primary" size="sm" onClick={() => pick(c.source_id)}>
                  Use
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function SourceBadge({ source }: { source: string }) {
  if (source === "soundcloud") {
    return (
      <span className="inline-flex items-center gap-0.5 text-[#ff5500]">
        <Cloud className="h-2.5 w-2.5" />
        SC
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-danger">
      <Youtube className="h-2.5 w-2.5" />
      YT
    </span>
  );
}

function ConfidenceBadge({ score }: { score: number }) {
  const tone =
    score >= 0.85 ? "text-success" : score >= 0.6 ? "text-warning" : "text-danger";
  return (
    <span className={cn("text-2xs font-mono tracking-wider w-12 text-right", tone)}>
      {score.toFixed(2)}
    </span>
  );
}
