import { create } from "zustand";
import type { YouTubeMatch } from "@/lib/types";

export interface MatchReviewState {
  trackId: string;
  candidates: YouTubeMatch[];
}

interface LogLine {
  ts: number;
  level: "INFO" | "OK" | "WARN" | "ERROR";
  trackId: string;
  line: string;
}

interface DownloadsState {
  /** Pending match-review requests, FIFO. The modal shows the head. */
  reviewQueue: MatchReviewState[];
  logs: LogLine[];

  /** Append a review request. De-dupes by track_id (re-issued events update candidates). */
  enqueueReview: (r: MatchReviewState) => void;
  /** Drop the request for a given track (after the user picks or skips it). */
  resolveReview: (trackId: string) => void;
  /** Drop the head and surface the next one. */
  advanceReview: () => void;
  /** Manually clear the entire queue. */
  clearReviews: () => void;

  /** Compatibility shim for older callsites. Still works as a single-slot setter. */
  setReviewing: (r: MatchReviewState | null) => void;

  pushLog: (l: LogLine) => void;
  clearLogs: () => void;
}

export const useDownloadsStore = create<DownloadsState>((set) => ({
  reviewQueue: [],
  logs: [],

  enqueueReview: (r) =>
    set((s) => {
      const existingIdx = s.reviewQueue.findIndex((q) => q.trackId === r.trackId);
      if (existingIdx === -1) {
        return { reviewQueue: [...s.reviewQueue, r] };
      }
      // Update in place — keeps queue order, refreshes candidates.
      const next = [...s.reviewQueue];
      next[existingIdx] = r;
      return { reviewQueue: next };
    }),

  resolveReview: (trackId) =>
    set((s) => ({ reviewQueue: s.reviewQueue.filter((q) => q.trackId !== trackId) })),

  advanceReview: () =>
    set((s) => ({ reviewQueue: s.reviewQueue.slice(1) })),

  clearReviews: () => set({ reviewQueue: [] }),

  setReviewing: (r) =>
    set((s) => {
      if (r === null) return { reviewQueue: s.reviewQueue.slice(1) };
      const existingIdx = s.reviewQueue.findIndex((q) => q.trackId === r.trackId);
      if (existingIdx === -1) return { reviewQueue: [...s.reviewQueue, r] };
      const next = [...s.reviewQueue];
      next[existingIdx] = r;
      return { reviewQueue: next };
    }),

  pushLog: (l) =>
    set((s) => ({
      logs: [...s.logs.slice(-499), l],
    })),
  clearLogs: () => set({ logs: [] }),
}));

/** Selector — returns the head of the queue (current modal). */
export const selectCurrentReview = (s: DownloadsState): MatchReviewState | null =>
  s.reviewQueue[0] ?? null;
