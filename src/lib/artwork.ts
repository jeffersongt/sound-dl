// Deterministic gradient art per track / tracklist.
// Stable seed -> two hues + an angle -> CSS gradient string.

const PALETTE: Array<[number, number]> = [
  [285, 320], // purple → magenta
  [200, 260], // blue → indigo
  [160, 200], // teal → cyan
  [30, 60],   // amber → yellow
  [340, 10],  // pink → red
  [250, 290], // indigo → purple
  [10, 40],   // red → orange
  [120, 160], // green → teal
  [40, 80],   // gold → lime
  [220, 280], // blue → violet
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function artGradient(seed: string): string {
  const h = hash(seed);
  const [a, b] = PALETTE[h % PALETTE.length];
  const angle = 30 + (h % 270);
  const sat = 55 + (h % 25);
  const light1 = 38 + (h % 12);
  const light2 = 22 + (h % 10);
  return `linear-gradient(${angle}deg, hsl(${a} ${sat}% ${light1}%) 0%, hsl(${b} ${sat - 8}% ${light2}%) 100%)`;
}
