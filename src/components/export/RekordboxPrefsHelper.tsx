import { X, Copy, Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

/**
 * Concise one-page guide for the post-export step: pointing Rekordbox at the
 * XML SoundDL just wrote so it shows up under the `rekordbox xml` sidebar.
 *
 * The reverse direction (export FROM Rekordbox to feed SoundDL) is no longer
 * documented here since SoundDL reads master.db directly via SQLCipher. The
 * fallback "Load XML manually" button on the bare-tree state covers the rare
 * case where direct read fails.
 */
export function RekordboxPrefsHelper({
  open,
  xmlPath,
  onClose,
}: {
  open: boolean;
  xmlPath: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const copy = async () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(xmlPath);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-[600px] max-w-[92vw] glass border border-line rounded-xl shadow-raised overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 h-12 border-b border-line-subtle">
          <div>
            <div className="text-2xs tracking-widest uppercase text-text-faint">
              Setup help
            </div>
            <h2 className="text-base font-semibold text-text leading-tight">
              Make Rekordbox read SoundDL's XML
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
          <p className="text-sm text-text-muted leading-relaxed">
            After SoundDL writes the XML to your output path, point Rekordbox at the same path so
            your tracks appear under <span className="text-text font-medium">rekordbox xml</span>{" "}
            in the sidebar.
          </p>

          <Step n={1} title="Show the rekordbox xml sidebar">
            <div className="text-xs text-text-muted mt-1 leading-relaxed">
              <span className="text-text">Preferences (⌘,) → View → Layout</span> → check{" "}
              <span className="text-text">"rekordbox xml"</span>. A new section appears in the
              sidebar.
            </div>
          </Step>

          <Step n={2} title="Set the Imported Library path">
            <div className="text-xs text-text-muted mt-1 leading-relaxed">
              <span className="text-text">Preferences → Advanced → Database → Imported Library</span>{" "}
              → Browse → choose:
            </div>
            <div className="mt-2 flex gap-2 items-center">
              <code className="flex-1 text-2xs font-mono text-text bg-bg-subtle border border-line rounded px-2 py-1.5 truncate">
                {xmlPath}
              </code>
              <Button variant="secondary" size="sm" onClick={copy}>
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </Step>

          <Step n={3} title="Quit and relaunch Rekordbox">
            <div className="text-xs text-text-muted mt-1 leading-relaxed">
              Rekordbox caches the XML at launch — the new content only appears after a full
              restart. <span className="text-text">⌘Q</span>, then reopen.
            </div>
          </Step>

          <Step n={4} title="Drag tracks into Collection">
            <div className="text-xs text-text-muted mt-1 leading-relaxed">
              Tracks under <span className="text-text">rekordbox xml</span> are read-only. Drag
              them into <span className="text-text">Collection</span> (or directly into a Collection
              playlist) to use them in your sets. Rekordbox analyzes BPM/key on first play.
            </div>
          </Step>
        </div>

        <div className="px-5 py-3 border-t border-line-subtle flex justify-end">
          <Button variant="primary" size="md" onClick={onClose}>
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <div className="h-6 w-6 rounded-md bg-accent-subtle text-accent grid place-items-center text-xs font-mono shrink-0">
        {n}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-text">{title}</div>
        {children}
      </div>
    </div>
  );
}
