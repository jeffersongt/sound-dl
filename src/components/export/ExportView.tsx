import { useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  FolderOpen,
  FileCheck,
  Locate,
  ExternalLink,
  ListMusic,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { RbPlaylistNode, Tracklist } from "@/lib/types";
import { tauri, type RbCollection, type RbTrack } from "@/lib/tauri";
import { useSettingsStore } from "@/stores/settings";
import { log } from "@/lib/logger";
import {
  useExportStore,
  collectReferencedTrackIds,
} from "@/stores/export";
import { RekordboxTree } from "./RekordboxTree";
import { TrackPicker } from "./TrackPicker";
import { RekordboxPrefsHelper } from "./RekordboxPrefsHelper";
import { ExportPathModal } from "./ExportPathModal";

const PREFS_HELPER_SEEN_KEY = "sounddl.prefsHelperSeen";

export function ExportView({
  tracklists,
  onBack,
}: {
  tracklists: Tracklist[];
  onBack?: () => void;
}) {
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);
  const tree = useExportStore((s) => s.tree);
  const setTree = useExportStore((s) => s.setTree);
  const loaded = useExportStore((s) => s.loaded);
  const syncSoundDLImports = useExportStore((s) => s.syncSoundDLImports);
  const setRekordboxTracks = useExportStore((s) => s.setRekordboxTracks);

  const [outPath, setOutPath] = useState(settings.rekordbox_xml_path);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<null | {
    xml_path: string;
    tracks_exported: number;
    tracklists_exported: number;
  }>(null);
  const [error, setError] = useState<string | null>(null);
  const [helperOpen, setHelperOpen] = useState(false);
  const [pathModalOpen, setPathModalOpen] = useState(false);

  // Initial seed: try the encrypted master.db first (zero user action needed),
  // fall back to a Rekordbox-exported XML if the user has set one. Runs once
  // per app lifetime — subsequent edits live in the in-memory tree.
  useEffect(() => {
    if (loaded) return;
    void (async () => {
      let existingTree: RbPlaylistNode | null = null;
      if (tauri.isAvailable()) {
        // 1. If user explicitly set a custom library XML in Settings, honor it.
        if (settings.rekordbox_library_path) {
          try {
            const lib = await tauri.readRekordboxXml(settings.rekordbox_library_path);
            if (lib) {
              existingTree = lib.root;
              setRekordboxTracks(lib.tracks);
              log.debug("[export] loaded tree from custom XML", settings.rekordbox_library_path);
            }
          } catch (e) {
            log.warn("[export] custom XML read failed", e);
          }
        }
        // 2. Else try master.db direct (the default zero-config path).
        if (!existingTree) {
          try {
            const lib = await tauri.readRekordboxMasterDb();
            if (lib) {
              existingTree = lib.root;
              setRekordboxTracks(lib.tracks);
              log.debug("[export] loaded tree from master.db", {
                children: lib.root.type === "folder" ? lib.root.children.length : 0,
                tracks: lib.tracks.length,
              });
            }
          } catch (e) {
            log.warn("[export] master.db read failed", e);
          }
        }
      }
      const root: RbPlaylistNode =
        existingTree && existingTree.type === "folder"
          ? { type: "folder", name: "ROOT", children: [...existingTree.children] }
          : { type: "folder", name: "ROOT", children: [] };
      setTree(root);
    })();
  }, [loaded, setTree, settings.rekordbox_xml_path]);

  // Continuous sync of the "SoundDL imports" folder against the latest
  // download state. Non-destructive: appends new playlists & track_keys, never
  // removes anything the user edited. Triggered each time the set of `done`
  // tracks changes — so finishing a download mid-Export updates the tree.
  const doneFingerprint = useMemo(
    () =>
      tracklists
        .map((tl) => `${tl.id}:${tl.tracks.filter((t) => t.status === "done").map((t) => t.id).join(",")}`)
        .join("|"),
    [tracklists]
  );
  useEffect(() => {
    if (!loaded) return;
    syncSoundDLImports(
      tracklists.map((tl) => ({
        name: tl.name,
        tracks: tl.tracks.map((t) => ({ id: t.id, status: t.status })),
      }))
    );
    // Intentionally depend on the fingerprint so we re-run only when done set changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, doneFingerprint]);

  useEffect(() => {
    setOutPath(settings.rekordbox_xml_path);
  }, [settings.rekordbox_xml_path]);

  const referencedIds = useMemo(() => collectReferencedTrackIds(tree), [tree]);

  const rekordboxTracks = useExportStore((s) => s.rekordboxTracks);

  /**
   * Unified track index = SoundDL downloads ∪ Rekordbox library tracks.
   *
   * Both sources are needed when generating the XML: playlist references in
   * the tree can point at either an existing Rekordbox track (numeric ID
   * loaded from master.db) or a freshly downloaded SoundDL track (UUID). If
   * we omit the Rekordbox half, every existing track in your psytrance /
   * techno / etc. playlists is silently dropped at export — the playlists
   * appear in `rekordbox xml` but with only the new drops, not the originals.
   */
  const trackIndex = useMemo(() => {
    const m = new Map<string, RbTrack>();
    // Existing Rekordbox library tracks (from master.db read).
    for (const [id, t] of Object.entries(rekordboxTracks)) {
      m.set(id, {
        track_id: id,
        title: t.title,
        artist: t.artist,
        album: t.album,
        duration_sec: t.duration_sec,
        bpm: t.bpm,
        musical_key: t.musical_key,
        absolute_path: t.absolute_path,
      });
    }
    // SoundDL downloads — overwrite if the same id collides (shouldn't, since
    // SoundDL ids are UUIDs and Rekordbox ids are numeric strings, but
    // defensive).
    for (const tl of tracklists) {
      for (const t of tl.tracks) {
        if (t.status !== "done" || !t.download_path) continue;
        m.set(t.id, {
          track_id: t.id,
          title: t.title,
          artist: t.artist,
          album: t.album,
          duration_sec: t.duration_sec,
          bpm: t.bpm,
          musical_key: t.musical_key,
          absolute_path: t.download_path,
        });
      }
    }
    return m;
  }, [tracklists, rekordboxTracks]);

  const selectedTracks: RbTrack[] = useMemo(
    () =>
      Array.from(referencedIds)
        .map((id) => trackIndex.get(id))
        .filter((t): t is RbTrack => Boolean(t)),
    [referencedIds, trackIndex]
  );

  const totalDone = useMemo(
    () => tracklists.reduce((acc, tl) => acc + tl.tracks.filter((t) => t.status === "done").length, 0),
    [tracklists]
  );

  // How many of the user's NEW SoundDL downloads are referenced somewhere in
  // the tree — independent of how many existing Rekordbox tracks are also
  // referenced. Drives the "X downloaded · Y assigned" header stat.
  const downloadsInTree = useMemo(() => {
    let n = 0;
    for (const tl of tracklists) {
      for (const t of tl.tracks) {
        if (t.status === "done" && referencedIds.has(t.id)) n += 1;
      }
    }
    return n;
  }, [tracklists, referencedIds]);

  const stats = {
    tracks: selectedTracks.length, // total in COLLECTION (RB + SoundDL)
    playlists: countPlaylists(tree),
    sizeGb: downloadsInTree * 0.017, // SoundDL output ≈ 17 MB / 7m; existing tracks unknown
    done: totalDone,
    downloadsAssigned: downloadsInTree,
  };

  /**
   * Two-step export flow:
   * 1. The big primary button calls `requestExport()` which validates the
   *    state and opens the path-confirmation modal.
   * 2. The modal calls `runExport(path)` which actually writes the XML.
   * This keeps the user in control of where files land and avoids silent
   * overwrites of a default they may have forgotten about.
   */
  const requestExport = () => {
    setError(null);
    setResult(null);
    if (!tauri.isAvailable()) {
      setError("Export runs in the Tauri desktop app. Launch with `pnpm tauri dev` first.");
      return;
    }
    if (totalDone === 0) {
      setError(
        "No completed downloads yet. Finish at least one download from the Library tab first."
      );
      return;
    }
    setPathModalOpen(true);
  };

  const runExport = async (path: string) => {
    setError(null);
    setResult(null);

    log.debug("[export] confirm", {
      path,
      selectedTracks: selectedTracks.length,
      totalDone,
      treeChildren: tree.type === "folder" ? tree.children.length : 0,
    });

    // Build the export collection. Prefer the user-edited tree, but if it has
    // no track refs even though we have done tracks, fall back to a flat dump
    // of every downloaded track grouped by tracklist. This makes the export
    // button "just work" regardless of tree state.
    let collection: RbCollection;
    let usedFallback = false;
    if (selectedTracks.length > 0) {
      collection = { tracks: selectedTracks, tracklists: [], tree };
    } else {
      usedFallback = true;
      const fallbackTracks: RbTrack[] = [];
      const fallbackChildren: RbPlaylistNode[] = [];
      for (const tl of tracklists) {
        const ids: string[] = [];
        for (const t of tl.tracks) {
          if (t.status !== "done" || !t.download_path) continue;
          fallbackTracks.push({
            track_id: t.id,
            title: t.title,
            artist: t.artist,
            album: t.album,
            duration_sec: t.duration_sec,
            bpm: t.bpm,
            musical_key: t.musical_key,
            absolute_path: t.download_path,
          });
          ids.push(t.id);
        }
        if (ids.length > 0) {
          fallbackChildren.push({ type: "playlist", name: tl.name, track_keys: ids });
        }
      }
      const fallbackTree: RbPlaylistNode = {
        type: "folder",
        name: "ROOT",
        children: [{ type: "folder", name: "SoundDL imports", children: fallbackChildren }],
      };
      collection = { tracks: fallbackTracks, tracklists: [], tree: fallbackTree };
      log.debug("[export] tree was empty, using flat fallback", {
        tracks: fallbackTracks.length,
        playlists: fallbackChildren.length,
      });
    }

    setBusy(true);
    try {
      const summary = await tauri.exportRekordboxXml(path, collection);
      log.debug("[export] success", summary, { usedFallback });
      setResult(summary);
      update({ rekordbox_xml_path: summary.xml_path });
      setOutPath(summary.xml_path);
      setPathModalOpen(false);
      // First-run prefs helper — only the very first export.
      if (typeof localStorage !== "undefined" && !localStorage.getItem(PREFS_HELPER_SEEN_KEY)) {
        setHelperOpen(true);
        localStorage.setItem(PREFS_HELPER_SEEN_KEY, "1");
      }
    } catch (e) {
      log.error("[export] failed", e);
      const msg = (e as { message?: string })?.message ?? String(e);
      setError(`Export failed: ${msg}`);
    } finally {
      setBusy(false);
    }
  };

  /**
   * Refresh the Rekordbox library tree from the encrypted master.db. Replaces
   * the existing tree wholesale — user-added folders/playlists in the
   * "SoundDL imports" section are re-synced afterwards via syncSoundDLImports.
   */
  const refreshFromDb = async () => {
    if (!tauri.isAvailable()) return;
    setError(null);
    try {
      const lib = await tauri.readRekordboxMasterDb();
      if (!lib || lib.root.type !== "folder") {
        setError(
          "Couldn't read Rekordbox master.db. Use 'Load library XML…' as a fallback."
        );
        return;
      }
      setRekordboxTracks(lib.tracks);
      setTree({ type: "folder", name: "ROOT", children: [...lib.root.children] });
    } catch (e) {
      const msg = (e as { message?: string })?.message ?? String(e);
      setError(`Couldn't read master.db: ${msg}. Try Load library XML… instead.`);
    }
  };

  /**
   * Open a Rekordbox-exported XML, parse the full tree, and merge it into the
   * current tree. Useful when the master.db direct-read fails (e.g. on a
   * Rekordbox 7+ key change).
   */
  const loadLibrary = async () => {
    if (!tauri.isAvailable()) return;
    setError(null);
    const { open } = await import("@tauri-apps/plugin-dialog");
    const chosen = await open({
      filters: [{ name: "Rekordbox XML", extensions: ["xml"] }],
      defaultPath: outPath,
    });
    if (typeof chosen !== "string") return;
    try {
      const lib = await tauri.readRekordboxXml(chosen);
      if (!lib || lib.root.type !== "folder") {
        setError(`Couldn't parse ${chosen} as a Rekordbox XML.`);
        return;
      }
      setRekordboxTracks(lib.tracks);
      // Replace the tree wholesale with the imported library, then re-sync the
      // SoundDL imports folder so completed downloads remain accessible.
      setTree({
        type: "folder",
        name: "ROOT",
        children: [...lib.root.children],
      });
      // The sync effect will run again because `loaded` flips true via setTree.
    } catch (e) {
      const msg = (e as { message?: string })?.message ?? String(e);
      setError(`Couldn't read library: ${msg}`);
    }
  };

  // Detect when the tree only has the SoundDL imports folder — that's the "you
  // haven't loaded a real Rekordbox library yet" state, surface a CTA.
  const treeIsBare =
    tree.type === "folder" &&
    tree.children.length <= 1 &&
    (tree.children.length === 0 ||
      (tree.children[0].type === "folder" && tree.children[0].name === "SoundDL imports"));

  return (
    <section className="flex-1 min-w-0 flex flex-col bg-bg overflow-hidden">
      <header className="px-8 pt-5 pb-4 border-b border-line-subtle shrink-0">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1 text-2xs tracking-widest uppercase text-text-faint hover:text-text mb-2 focus-ring rounded"
        >
          <ChevronLeft className="h-3 w-3" />
          Back to library
        </button>
        <div className="flex items-center gap-6">
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-text leading-tight">Rekordbox export</h1>
            <div className="mt-1 flex items-center gap-2 text-2xs tracking-wider text-text-muted font-mono">
              <span>{stats.downloadsAssigned}/{stats.done} downloads in playlists</span>
              {stats.done > 0 && stats.downloadsAssigned < stats.done && (
                <span className="text-warning">
                  ({stats.done - stats.downloadsAssigned} not assigned)
                </span>
              )}
            </div>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={requestExport}
            disabled={busy || stats.done === 0}
            title={
              stats.done === 0
                ? "Finish at least one download before exporting"
                : stats.downloadsAssigned === 0
                  ? `Will export all ${stats.done} downloads under "SoundDL imports"`
                  : undefined
            }
          >
            <ListMusic className="h-3 w-3" />
            {busy ? "Exporting…" : "Export to Rekordbox"}
          </Button>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-2xs text-danger">
            {error}
          </div>
        )}
        {result && (
          <div className="mt-3 rounded-xl border border-success/30 bg-success-subtle p-3">
            <div className="flex items-center gap-2 text-2xs text-success">
              <FileCheck className="h-3 w-3" />
              <span className="font-medium tracking-wider uppercase">XML written</span>
              <span className="text-text-muted">
                — {result.tracks_exported} tracks · {result.tracklists_exported} playlists
              </span>
            </div>
            <div className="mt-2 font-mono text-2xs text-text break-all">{result.xml_path}</div>
            <div className="mt-3 pt-3 border-t border-success/20">
              <div className="text-2xs tracking-widest uppercase text-text-faint mb-2">
                Now in Rekordbox — 4 steps
              </div>
              <ol className="space-y-1.5 text-xs text-text-muted">
                <li className="flex gap-2">
                  <span className="text-accent font-mono shrink-0">1.</span>
                  <span>
                    Open <span className="text-text">Rekordbox → Preferences (⌘,) → Advanced → Database</span>
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="text-accent font-mono shrink-0">2.</span>
                  <span>
                    Set <span className="text-text">Imported Library</span> to the path above
                    {typeof navigator !== "undefined" && navigator.clipboard && (
                      <button
                        onClick={() => navigator.clipboard?.writeText(result.xml_path)}
                        className="ml-2 text-accent hover:underline focus-ring rounded"
                      >
                        Copy path
                      </button>
                    )}
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="text-accent font-mono shrink-0">3.</span>
                  <span>
                    <span className="text-text">Restart Rekordbox</span> — it caches the XML on
                    launch so changes won't appear until you do
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="text-accent font-mono shrink-0">4.</span>
                  <span>
                    A new <span className="text-text">"rekordbox xml"</span> section appears in the
                    sidebar — drag tracks from there into <span className="text-text">Collection</span> to
                    use them in your sets (Rekordbox analyzes BPM/key on import)
                  </span>
                </li>
              </ol>
              <button
                onClick={() => setHelperOpen(true)}
                className="mt-3 inline-flex items-center gap-1 text-2xs text-accent hover:underline focus-ring rounded"
              >
                <ExternalLink className="h-2.5 w-2.5" />
                Detailed walkthrough with screenshots
              </button>
            </div>
          </div>
        )}
      </header>

      <div className="flex-1 min-h-0 flex">
        <TrackPicker tracklists={tracklists} />
        <div className="flex-1 min-w-0 overflow-y-auto sdl-scroll p-5 space-y-4">
          {treeIsBare && (
            <div className="rounded-xl border border-accent/30 bg-accent-subtle px-4 py-3 flex items-start gap-3">
              <ListMusic className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-text">
                  Load your Rekordbox library
                </div>
                <div className="text-2xs text-text-muted mt-1 leading-relaxed">
                  SoundDL reads <span className="text-text">~/Library/Pioneer/rekordbox/master.db</span>{" "}
                  directly (encrypted, but the v6 key is public). Click <span className="text-text">Refresh from Rekordbox</span>{" "}
                  and your real folders & playlists appear here, ready to receive your downloads.
                </div>
                <div className="mt-3 flex gap-2">
                  <Button variant="primary" size="sm" onClick={refreshFromDb}>
                    <Locate className="h-3 w-3" />
                    Refresh from Rekordbox
                  </Button>
                  <Button variant="secondary" size="sm" onClick={loadLibrary}>
                    <FolderOpen className="h-3 w-3" />
                    Load XML manually
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setHelperOpen(true)}>
                    Help
                  </Button>
                </div>
              </div>
            </div>
          )}
          {!treeIsBare && (
            <div className="flex items-center justify-between text-2xs tracking-widest uppercase text-text-faint">
              <span>Rekordbox library tree</span>
              <button
                onClick={refreshFromDb}
                className="text-accent hover:underline focus-ring rounded inline-flex items-center gap-1"
                title="Re-read master.db — picks up any new playlists you added in Rekordbox since opening SoundDL"
              >
                <Locate className="h-3 w-3" />
                Refresh from Rekordbox
              </button>
            </div>
          )}
          <RekordboxTree />
        </div>
      </div>

      <ExportPathModal
        open={pathModalOpen}
        initialPath={outPath}
        busy={busy}
        onConfirm={runExport}
        onClose={() => !busy && setPathModalOpen(false)}
      />
      <RekordboxPrefsHelper
        open={helperOpen}
        xmlPath={outPath}
        onClose={() => setHelperOpen(false)}
      />
    </section>
  );
}

function countPlaylists(node: RbPlaylistNode): number {
  if (node.type === "playlist") return 1;
  return node.children.reduce((acc, c) => acc + countPlaylists(c), 0);
}
