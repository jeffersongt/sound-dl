import type { Theme } from "./types";

/**
 * Apply a theme by setting data-theme on the root element. The CSS variables
 * in globals.css read off this attribute. "system" follows prefers-color-scheme.
 */
export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "system") {
    const dark =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.setAttribute("data-theme", dark ? "dark" : "light");
  } else {
    root.setAttribute("data-theme", theme);
  }
}

/**
 * Subscribe to OS theme changes when the user picks "system". Returns a
 * disposer.
 */
export function watchSystemTheme(callback: () => void): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mql = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = () => callback();
  mql.addEventListener?.("change", handler);
  return () => mql.removeEventListener?.("change", handler);
}
