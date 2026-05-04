// Persistent KV. Uses tauri-plugin-store when running inside a Tauri webview,
// localStorage in the browser (so `pnpm dev` still feels real), and an
// in-memory shim when neither is available.
//
// API is intentionally narrow — read/write by string key with JSON values.

import type { Store } from "@tauri-apps/plugin-store";

const isTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

class TauriStorage {
  private ready: Promise<Store>;

  constructor(filename: string) {
    this.ready = (async () => {
      const mod = await import("@tauri-apps/plugin-store");
      return await mod.load(filename, { autoSave: 250, defaults: {} });
    })();
  }

  async get<T>(key: string): Promise<T | null> {
    const s = await this.ready;
    const v = await s.get<T>(key);
    return v ?? null;
  }

  async set<T>(key: string, value: T): Promise<void> {
    const s = await this.ready;
    await s.set(key, value);
  }

  async clear(): Promise<void> {
    const s = await this.ready;
    await s.clear();
  }
}

class LocalStorage {
  constructor(private prefix: string) {}

  async get<T>(key: string): Promise<T | null> {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(this.prefix + ":" + key);
    if (raw == null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(this.prefix + ":" + key, JSON.stringify(value));
  }

  async clear(): Promise<void> {
    if (typeof localStorage === "undefined") return;
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(this.prefix + ":")) toRemove.push(k);
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  }
}

export interface PersistentStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
  clear(): Promise<void>;
}

export function createStore(filename: string): PersistentStore {
  if (isTauri()) return new TauriStorage(filename);
  return new LocalStorage(filename.replace(/\..*$/, ""));
}
