// SoundDL brand mark — 5 vertical bars, the 4th descends into a download arrow.
// Uses currentColor for the primary 4 bars so it inherits CSS color (text-accent
// in the topbar). The 3rd bar is a fixed lavender highlight for visual rhythm.

export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 256 256"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="SoundDL"
    >
      {/* bar 1 — short */}
      <rect x="36" y="116" width="22" height="48" rx="11" fill="currentColor" />
      {/* bar 2 — tall */}
      <rect x="78" y="56" width="26" height="160" rx="13" fill="currentColor" />
      {/* bar 3 — medium, lavender highlight */}
      <rect x="124" y="92" width="22" height="88" rx="11" fill="#E9D5FF" />
      {/* bar 4 — tallest, becomes a download arrow */}
      <path
        d="M168 56 h26 v122 h18 l-31 38 l-31 -38 h18 v-122 z"
        fill="currentColor"
      />
      {/* bar 5 — short */}
      <rect x="220" y="116" width="22" height="48" rx="11" fill="currentColor" />
    </svg>
  );
}
