// Tiny logger that only emits in development. Vite's `import.meta.env.DEV` is
// `true` for `pnpm dev` / `pnpm tauri dev` and `false` for `pnpm tauri build`,
// so production bundles strip debug output without manual gating.
//
// Use:
//   import { log } from "@/lib/logger";
//   log.debug("[export] click", { foo, bar });
//   log.warn("…");
//   log.error("…");

const isDev = import.meta.env.DEV;

export const log = {
  debug: (...args: unknown[]) => {
    if (isDev) console.debug(...args);
  },
  info: (...args: unknown[]) => {
    if (isDev) console.info(...args);
  },
  warn: (...args: unknown[]) => {
    console.warn(...args);
  },
  error: (...args: unknown[]) => {
    console.error(...args);
  },
};
