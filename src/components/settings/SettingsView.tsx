import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ChevronLeft, ExternalLink, Sun, Moon, Monitor } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSettingsStore } from "@/stores/settings";
import { useTracklistsStore } from "@/stores/tracklists";
import { tauri } from "@/lib/tauri";
import { RekordboxPrefsHelper } from "@/components/export/RekordboxPrefsHelper";
import type { Theme } from "@/lib/types";

const SECTIONS = ["Downloads", "Rekordbox", "About"] as const;
type Section = (typeof SECTIONS)[number];

export function SettingsView({ onBack }: { onBack?: () => void }) {
  const [section, setSection] = useState<Section>("Downloads");

  return (
    <section className="flex-1 min-w-0 flex bg-bg overflow-hidden">
      <aside className="w-48 shrink-0 border-r border-line-subtle bg-bg-subtle flex flex-col">
        <div className="px-3 pt-3 pb-2">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1 text-2xs tracking-widest uppercase text-text-faint hover:text-text mb-3 focus-ring rounded"
          >
            <ChevronLeft className="h-3 w-3" />
            Back
          </button>
          <div className="text-2xs tracking-widest uppercase text-text-faint mb-2">Settings</div>
        </div>
        <nav className="px-2 pb-3 space-y-0.5">
          {SECTIONS.map((s) => (
            <button
              key={s}
              onClick={() => setSection(s)}
              className={cn(
                "w-full text-left px-2.5 h-7 rounded-md text-sm transition-colors focus-ring",
                section === s
                  ? "bg-surface-raised text-text"
                  : "text-text-muted hover:text-text hover:bg-surface-raised/50"
              )}
            >
              {s}
            </button>
          ))}
        </nav>
        <div className="mt-auto px-3 py-3 border-t border-line-subtle">
          <div className="text-2xs font-mono text-text-faint leading-relaxed">
            SOUNDDL v1.0.0
            <br />
            TAURI 2 · {navigatorPlatform()}
          </div>
        </div>
      </aside>

      <div className="flex-1 overflow-y-auto sdl-scroll">
        <div className="px-8 pt-6 pb-4 border-b border-line-subtle">
          <h1 className="text-xl font-bold text-text">{section}</h1>
          <p className="text-sm text-text-muted mt-1">{HEADLINES[section]}</p>
        </div>
        <div className="px-8 py-6 max-w-2xl space-y-5">
          {section === "Downloads" && <DownloadsPane />}
          {section === "Rekordbox" && <RekordboxPane />}
          {section === "About" && <AboutPane />}
        </div>
      </div>
    </section>
  );
}

const HEADLINES: Record<Section, string> = {
  Downloads: "Where files land and how many tracks run in parallel.",
  Rekordbox: "Library source and XML export path.",
  About: "Version and reset.",
};

function navigatorPlatform() {
  if (typeof navigator === "undefined") return "—";
  return navigator.platform || "—";
}

function DownloadsPane() {
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);

  const pickFolder = async () => {
    if (!tauri.isAvailable()) return;
    const { open } = await import("@tauri-apps/plugin-dialog");
    const chosen = await open({ directory: true, defaultPath: settings.download_folder });
    if (typeof chosen === "string") update({ download_folder: chosen });
  };

  return (
    <>
      <Field label="Download folder" hint="Tracks land in a subfolder per tracklist.">
        <div className="flex gap-2">
          <Input value={settings.download_folder} readOnly />
          <Button variant="secondary" size="md" onClick={pickFolder} disabled={!tauri.isAvailable()}>
            Change
          </Button>
        </div>
      </Field>

      <Field
        label="Concurrent downloads"
        hint="How many tracks run in parallel. 3 is a good balance for most networks."
      >
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={1}
            max={5}
            value={settings.concurrent_downloads}
            onChange={(e) => update({ concurrent_downloads: Number(e.target.value) })}
            className="flex-1 accent-accent"
          />
          <span className="text-sm font-mono text-text w-6 text-right">
            {settings.concurrent_downloads}
          </span>
        </div>
      </Field>
    </>
  );
}

function RekordboxPane() {
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);
  const [helperOpen, setHelperOpen] = useState(false);

  const pickWritePath = async () => {
    if (!tauri.isAvailable()) return;
    const { save } = await import("@tauri-apps/plugin-dialog");
    const chosen = await save({
      defaultPath: settings.rekordbox_xml_path,
      filters: [{ name: "Rekordbox XML", extensions: ["xml"] }],
    });
    if (chosen) update({ rekordbox_xml_path: chosen });
  };

  return (
    <>
      <Field
        label="XML export path"
        hint="Where SoundDL writes the XML on Export. In Rekordbox, set Preferences → Advanced → Database → Imported Library to this same path."
      >
        <div className="flex gap-2">
          <Input value={settings.rekordbox_xml_path} readOnly />
          <Button variant="secondary" size="md" onClick={pickWritePath} disabled={!tauri.isAvailable()}>
            Change
          </Button>
        </div>
      </Field>

      <button
        onClick={() => setHelperOpen(true)}
        className="inline-flex items-center gap-1.5 text-2xs text-accent hover:underline focus-ring rounded"
      >
        <ExternalLink className="h-3 w-3" />
        Open the full Rekordbox setup guide
      </button>

      <RekordboxPrefsHelper
        open={helperOpen}
        xmlPath={settings.rekordbox_xml_path}
        onClose={() => setHelperOpen(false)}
      />
    </>
  );
}

function AboutPane() {
  const reset = useTracklistsStore((s) => s.resetAll);
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);

  const themes: Array<{ id: Theme; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "dark", label: "Dark", icon: Moon },
    { id: "light", label: "Light", icon: Sun },
    { id: "system", label: "System", icon: Monitor },
  ];

  const showIntroAgain = () => {
    if (typeof localStorage !== "undefined") localStorage.removeItem("sounddl.onboarding.seen");
    location.reload();
  };

  return (
    <>
      <div className="rounded-xl border border-line bg-surface p-5">
        <div className="text-2xs tracking-widest uppercase text-text-faint">SoundDL</div>
        <div className="text-2xl font-bold text-text mt-1">v1.0.0</div>
        <div className="mt-3 text-sm text-text-muted leading-relaxed">
          Tauri 2 · React · Vite. Personal use — backups of owned tracks and DJ set preparation.
          Not for redistribution.
        </div>
      </div>

      <Field label="Theme">
        <div className="grid grid-cols-3 gap-2">
          {themes.map((t) => {
            const active = settings.theme === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => update({ theme: t.id })}
                className={cn(
                  "flex flex-col items-center justify-center gap-1.5 rounded-lg border py-3 transition-colors focus-ring",
                  active
                    ? "bg-accent-subtle border-accent/40 text-accent"
                    : "bg-surface border-line text-text hover:border-line-strong"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="text-xs font-medium">{t.label}</span>
              </button>
            );
          })}
        </div>
      </Field>

      <Field label="Onboarding" hint="Re-show the welcome walkthrough next launch.">
        <Button variant="secondary" size="sm" onClick={showIntroAgain}>
          Show intro again
        </Button>
      </Field>

      <Field label="Reset" hint="Removes every stored tracklist and the export tree. Cannot be undone.">
        <Button
          variant="danger"
          size="sm"
          onClick={() => {
            if (confirm("Delete every tracklist? This cannot be undone.")) reset();
          }}
        >
          Reset all tracklists…
        </Button>
      </Field>
    </>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-2xs tracking-widest uppercase text-text-faint mb-1.5">{label}</div>
      {children}
      {hint && <div className="text-2xs text-text-muted mt-1.5">{hint}</div>}
    </div>
  );
}
