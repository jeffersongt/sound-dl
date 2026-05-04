import { useEffect, useRef, useState } from "react";
import { X, FolderOpen, FileCheck, AlertTriangle, Shield } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { tauri } from "@/lib/tauri";

const REKORDBOX_DEFAULT = "~/Library/Pioneer/rekordbox/rekordbox.xml";

/**
 * Confirmation modal shown when the user clicks "Export to Rekordbox".
 * Lets them verify or edit the destination path one last time before SoundDL
 * overwrites the file. Two quick presets:
 *   - Rekordbox default → ~/Library/Pioneer/rekordbox/rekordbox.xml
 *   - Whatever was last set in Settings
 * + a Browse button for arbitrary locations.
 */
export function ExportPathModal({
  open,
  initialPath,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  initialPath: string;
  busy: boolean;
  onConfirm: (path: string) => void;
  onClose: () => void;
}) {
  const [path, setPath] = useState(initialPath);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setPath(initialPath);
      // Defer focus so the modal's transition doesn't steal it.
      setTimeout(() => inputRef.current?.select(), 50);
    }
  }, [open, initialPath]);

  if (!open) return null;

  const isRekordboxDefault =
    path.endsWith("/rekordbox.xml") || path === REKORDBOX_DEFAULT;

  const browse = async () => {
    if (!tauri.isAvailable()) return;
    const { save } = await import("@tauri-apps/plugin-dialog");
    const chosen = await save({
      defaultPath: path,
      filters: [{ name: "Rekordbox XML", extensions: ["xml"] }],
    });
    if (chosen) setPath(chosen);
  };

  const usePreset = (preset: string) => setPath(preset);

  const submit = () => {
    if (!path.trim() || busy) return;
    onConfirm(path.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-[640px] max-w-[92vw] glass border border-line rounded-xl shadow-raised overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 h-12 border-b border-line-subtle">
          <div className="min-w-0">
            <div className="text-2xs tracking-widest uppercase text-text-faint">Export</div>
            <h2 className="text-base font-semibold text-text leading-tight">
              Where should SoundDL write the XML?
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-text-muted hover:text-text rounded p-1 hover:bg-surface-raised"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-2xs tracking-widest uppercase text-text-faint mb-1.5 block">
              Destination
            </label>
            <div className="flex gap-2">
              <input
                ref={inputRef}
                value={path}
                onChange={(e) => setPath(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submit();
                  if (e.key === "Escape") onClose();
                }}
                placeholder="~/Library/Pioneer/rekordbox/rekordbox.xml"
                className="flex-1 h-9 rounded-md bg-bg-subtle border border-line px-3 text-sm font-mono text-text placeholder:text-text-faint focus-ring"
              />
              <Button variant="secondary" size="md" onClick={browse} disabled={!tauri.isAvailable()}>
                <FolderOpen className="h-3.5 w-3.5" />
                Browse
              </Button>
            </div>
            <p className="text-2xs text-text-muted mt-1.5 leading-relaxed">
              Only this XML file is written or overwritten. Make sure Rekordbox's "Imported
              Library" setting points to the same path so it can read it.
            </p>
          </div>

          <button
            onClick={() => usePreset(REKORDBOX_DEFAULT)}
            disabled={isRekordboxDefault}
            className={
              "w-full rounded-lg border p-3 text-left transition-colors focus-ring " +
              (isRekordboxDefault
                ? "bg-accent-subtle border-accent/40 cursor-default"
                : "bg-surface border-line hover:border-line-strong")
            }
          >
            <div className="flex items-center gap-2">
              <span className={"text-sm font-medium " + (isRekordboxDefault ? "text-accent" : "text-text")}>
                Use Rekordbox default path
              </span>
              {isRekordboxDefault && (
                <span className="text-2xs tracking-widest uppercase text-success">Selected</span>
              )}
            </div>
            <div className="text-2xs text-text-muted mt-1 font-mono break-all">
              {REKORDBOX_DEFAULT}
            </div>
          </button>

          <div className="rounded-lg border border-success/20 bg-success-subtle px-3 py-2.5 text-2xs flex items-start gap-2">
            <Shield className="h-3 w-3 shrink-0 mt-0.5 text-success" />
            <div className="leading-relaxed text-text-muted">
              <span className="text-success font-medium">Your Rekordbox library is safe.</span>{" "}
              SoundDL only writes this single XML file. Your{" "}
              <span className="font-mono text-text">master.db</span> (real playlists, hot cues, beat
              grids) is never touched — Pioneer's design treats it as private.
            </div>
          </div>

          <div className="rounded-lg border border-warning/20 bg-warning-subtle px-3 py-2 text-2xs text-warning flex items-start gap-2">
            <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              After export, <span className="font-medium">quit and relaunch Rekordbox</span> for it
              to pick up the new XML — it caches the file at launch.
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-line-subtle flex items-center justify-between">
          <button
            onClick={onClose}
            className="text-2xs text-text-muted hover:text-text focus-ring rounded"
          >
            Cancel
          </button>
          <Button variant="primary" size="md" onClick={submit} disabled={busy || !path.trim()}>
            <FileCheck className="h-3.5 w-3.5" />
            {busy ? "Writing…" : "Export to this path"}
          </Button>
        </div>
      </div>
    </div>
  );
}

