import { useEffect, useMemo, useState } from "react";
import { Sidebar } from "@/components/shell/Sidebar";
import { Topbar, type View } from "@/components/shell/Topbar";
import { TracklistView } from "@/components/tracklist/TracklistView";
import { NoTracklistSelected } from "@/components/tracklist/EmptyState";
import { DownloadQueue } from "@/components/downloads/DownloadQueue";
import { ImportModal } from "@/components/import/ImportModal";
import { ExportView } from "@/components/export/ExportView";
import { SettingsView } from "@/components/settings/SettingsView";
import { MatchReviewModal } from "@/components/match-review/MatchReviewModal";
import { OnboardingModal } from "@/components/onboarding/OnboardingModal";
import { useTracklistsStore } from "@/stores/tracklists";
import { useSettingsStore } from "@/stores/settings";
import { useDownloadsStore } from "@/stores/downloads";
import { tauri, type DownloadConfig, type DownloadRequest } from "@/lib/tauri";
import { applyTheme, watchSystemTheme } from "@/lib/theme";
import type { Track, Tracklist } from "@/lib/types";

function App() {
  const [view, setView] = useState<View>("library");
  const [importOpen, setImportOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(() => {
    if (typeof localStorage === "undefined") return false;
    return !localStorage.getItem("sounddl.onboarding.seen");
  });

  const tracklists = useTracklistsStore((s) => s.tracklists);
  const selectedId = useTracklistsStore((s) => s.selectedId);
  const hydrated = useTracklistsStore((s) => s.hydrated);
  const hydrate = useTracklistsStore((s) => s.hydrate);
  const selectTracklist = useTracklistsStore((s) => s.selectTracklist);
  const renameTracklist = useTracklistsStore((s) => s.renameTracklist);
  const deleteTracklist = useTracklistsStore((s) => s.deleteTracklist);
  const addTrack = useTracklistsStore((s) => s.addTrack);
  const updateTrack = useTracklistsStore((s) => s.updateTrack);
  const removeTrack = useTracklistsStore((s) => s.removeTrack);
  const toggleSelectTrack = useTracklistsStore((s) => s.toggleSelectTrack);
  const patchTrackById = useTracklistsStore((s) => s.patchTrackById);

  const hydrateSettings = useSettingsStore((s) => s.hydrate);
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.update);

  const enqueueReview = useDownloadsStore((s) => s.enqueueReview);
  const pushLog = useDownloadsStore((s) => s.pushLog);

  useEffect(() => {
    void hydrate();
    void hydrateSettings().then(async () => {
      // Auto-detect Rekordbox config path on first hydration if the user is
      // still on the placeholder default. Non-blocking.
      if (!tauri.isAvailable()) return;
      const current = useSettingsStore.getState().settings.rekordbox_xml_path;
      if (current && !current.startsWith("~/Library/Pioneer/rekordbox/sounddl.xml") && !current.startsWith("~")) {
        return;
      }
      try {
        const info = await tauri.detectRekordboxPath();
        if (info?.default_xml_path) {
          updateSettings({ rekordbox_xml_path: info.default_xml_path });
        }
      } catch {
        /* ignore — keep placeholder */
      }
    });
  }, [hydrate, hydrateSettings, updateSettings]);

  // Apply the user's chosen theme as soon as it's hydrated, and re-apply on
  // OS theme change when in "system" mode.
  useEffect(() => {
    applyTheme(settings.theme);
    if (settings.theme !== "system") return;
    return watchSystemTheme(() => applyTheme("system"));
  }, [settings.theme]);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    if (tauri.isAvailable()) {
      void tauri
        .listenAll({
          onProgress: (e) => {
            patchTrackById(e.track_id, {
              progress: e.percent,
              bytes_per_sec: e.bytes_per_sec,
              eta_sec: e.eta_sec,
            });
          },
          onStatus: (e) => {
            patchTrackById(e.track_id, { status: e.status as Track["status"] });
          },
          onNeedsReview: (e) => {
            enqueueReview({ trackId: e.track_id, candidates: e.candidates });
          },
          onComplete: (e) => {
            patchTrackById(e.track_id, {
              status: "done",
              download_path: e.file_path,
              progress: 1,
            });
          },
          onError: (e) => {
            patchTrackById(e.track_id, { status: "error", error_message: e.message });
          },
          onLog: (e) => {
            pushLog({ ts: Date.now(), level: e.level, trackId: e.track_id, line: e.line });
          },
        })
        .then((u) => {
          unlisten = u;
        });
    }
    return () => {
      unlisten?.();
    };
  }, [patchTrackById, pushLog, enqueueReview]);

  const selected = useMemo(
    () => tracklists.find((t) => t.id === selectedId) ?? null,
    [tracklists, selectedId]
  );

  const breadcrumb =
    view === "library"
      ? selected?.name
      : view === "export"
        ? "Rekordbox export"
        : "Settings";

  const enqueue = async (tl: Tracklist, tracks: Track[]) => {
    if (!tauri.isAvailable()) {
      alert("Downloads run in the Tauri desktop app. Launch with `pnpm tauri dev`.");
      return;
    }
    const cfg: DownloadConfig = {
      download_folder: settings.download_folder,
      output_format: settings.output_format,
      concurrent: settings.concurrent_downloads,
      // Hardcoded — both sources always queried, SC priority via matcher
      // bonus. The user toggle was removed in v1 to avoid the persisted
      // localStorage from older builds disabling SC silently.
      enabled_sources: ["youtube", "soundcloud"],
      match_strictness: settings.match_strictness,
    };
    for (const t of tracks) {
      patchTrackById(t.id, { status: "matching", progress: 0 });
      const req: DownloadRequest = {
        track_id: t.id,
        artist: t.artist,
        title: t.title,
        album: t.album,
        duration_sec: t.duration_sec,
        tracklist_name: tl.name,
      };
      try {
        await tauri.enqueueDownload(req, cfg);
      } catch (e) {
        const msg = (e as { message?: string })?.message ?? String(e);
        patchTrackById(t.id, { status: "error", error_message: msg });
      }
    }
  };

  const startDownload = () => {
    if (!selected) return;
    const targets = selected.tracks.filter((t) => t.status !== "done");
    void enqueue(selected, targets);
  };

  const queueSelected = () => {
    if (!selected) return;
    const targets = selected.tracks.filter((t) => t.selected_for_batch && t.status !== "done");
    void enqueue(selected, targets);
  };

  return (
    <div className="h-full w-full flex flex-col bg-bg text-text">
      <Topbar breadcrumb={breadcrumb} onImport={() => setImportOpen(true)} />

      <div className="flex-1 min-h-0 flex">
        <Sidebar
          tracklists={tracklists}
          selectedId={selectedId}
          onSelect={(id) => {
            selectTracklist(id);
            setView("library");
          }}
          onCreate={() => setImportOpen(true)}
          onView={setView}
          view={view}
          onRename={renameTracklist}
          onDelete={deleteTracklist}
        />

        {view === "library" && (
          <>
            {selected ? (
              <TracklistView
                tracklist={selected}
                onAddTrack={() =>
                  addTrack(selected.id, { artist: "", title: "" })
                }
                onImport={() => setImportOpen(true)}
                onStartDownload={startDownload}
                onQueueSelected={queueSelected}
                onRevealDownloads={() => {
                  // Reveal the first done track if any, else fall back to the
                  // per-tracklist subfolder, else to the user's download root.
                  const done = selected.tracks.find(
                    (t) => t.status === "done" && t.download_path
                  );
                  const target =
                    done?.download_path ?? `${settings.download_folder}/${selected.name}`;
                  void tauri.revealPath(target).catch((e) => {
                    const msg = (e as { message?: string })?.message ?? String(e);
                    alert(`Couldn't open folder: ${msg}`);
                  });
                }}
                onToggleSelect={(trackId) => toggleSelectTrack(selected.id, trackId)}
                onUpdateTrack={(trackId, patch) => updateTrack(selected.id, trackId, patch)}
                onRemoveTrack={(trackId) => removeTrack(selected.id, trackId)}
                onRename={(name) => renameTracklist(selected.id, name)}
                onReviewMatch={(trackId) => {
                  // Open review modal if we already have candidates pending; otherwise no-op.
                  // Real candidates come from the backend via the needs_review event.
                  const t = selected.tracks.find((tr) => tr.id === trackId);
                  if (t?.match_candidates) {
                    enqueueReview({ trackId, candidates: t.match_candidates });
                  }
                }}
              />
            ) : (
              <NoTracklistSelected onImport={() => setImportOpen(true)} />
            )}
            <DownloadQueue tracklist={selected} onShowExport={() => setView("export")} />
          </>
        )}

        {view === "export" && (
          <ExportView tracklists={tracklists} onBack={() => setView("library")} />
        )}
        {view === "settings" && <SettingsView onBack={() => setView("library")} />}
      </div>

      {!hydrated && <HydrationOverlay />}
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <MatchReviewModal />
      <OnboardingModal open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />
    </div>
  );
}

function HydrationOverlay() {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-bg">
      <div className="text-2xs tracking-widest uppercase text-text-faint animate-pulse-soft">
        Loading library…
      </div>
    </div>
  );
}

export default App;
