import type { Track, TrackStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<TrackStatus, string> = {
  ready: "Ready",
  queued: "Queued",
  matching: "Matching",
  downloading: "Downloading",
  converting: "Converting",
  done: "Done",
  error: "Error",
  low_match: "Low match",
  no_match: "No match",
};

const STATUS_COLOR: Record<TrackStatus, string> = {
  ready: "bg-success",
  queued: "bg-text-faint",
  matching: "bg-accent",
  downloading: "bg-accent",
  converting: "bg-accent",
  done: "bg-success",
  error: "bg-danger",
  low_match: "bg-warning",
  no_match: "bg-danger",
};

const STATUS_TEXT: Record<TrackStatus, string> = {
  ready: "text-success",
  queued: "text-text-muted",
  matching: "text-accent",
  downloading: "text-accent",
  converting: "text-accent",
  done: "text-success",
  error: "text-danger",
  low_match: "text-warning",
  no_match: "text-danger",
};

export function StatusPill({ track, className }: { track: Track; className?: string }) {
  const label =
    track.status === "downloading" && track.progress != null
      ? `${STATUS_LABEL.downloading} ${Math.round(track.progress * 100)}%`
      : STATUS_LABEL[track.status];

  const isPulsing =
    track.status === "matching" || track.status === "downloading" || track.status === "converting";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium tracking-wider uppercase",
        STATUS_TEXT[track.status],
        className
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          STATUS_COLOR[track.status],
          isPulsing && "animate-pulse-soft"
        )}
      />
      {label}
    </span>
  );
}

export function StatusDot({ status, className }: { status: TrackStatus; className?: string }) {
  return <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_COLOR[status], className)} />;
}
