import { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { X, Globe, FileText, Pencil, ExternalLink, FileUp, FileCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/utils";
import { useTracklistsStore } from "@/stores/tracklists";
import { detectAndParse, type ImportResult } from "@/lib/parsers";
import { tauri } from "@/lib/tauri";

type Tab = "spotify" | "csv" | "manual";

export function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("spotify");

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-[680px] max-w-[92vw] glass border border-line rounded-xl shadow-raised overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 h-12 border-b border-line-subtle">
          <div>
            <div className="text-2xs tracking-widest uppercase text-text-faint">Import</div>
            <h2 className="text-base font-semibold text-text leading-tight">New tracklist</h2>
          </div>
          <button
            onClick={onClose}
            className="text-text-muted hover:text-text rounded p-1 hover:bg-surface-raised"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pt-4 pb-2 flex items-center gap-1 border-b border-line-subtle">
          <TabBtn active={tab === "spotify"} onClick={() => setTab("spotify")} icon={Globe}>
            Spotify URL
          </TabBtn>
          <TabBtn active={tab === "csv"} onClick={() => setTab("csv")} icon={FileText}>
            File
          </TabBtn>
          <TabBtn active={tab === "manual"} onClick={() => setTab("manual")} icon={Pencil}>
            Manual
          </TabBtn>
        </div>

        <div className="p-5 min-h-[300px]">
          {tab === "spotify" && <SpotifyTab onClose={onClose} />}
          {tab === "csv" && <FileTab onClose={onClose} />}
          {tab === "manual" && <ManualTab onClose={onClose} />}
        </div>
      </div>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "h-8 px-3 inline-flex items-center gap-2 text-sm rounded-md transition-colors focus-ring",
        active
          ? "bg-surface-raised text-text"
          : "text-text-muted hover:text-text hover:bg-surface-raised/60"
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {children}
    </button>
  );
}

function SpotifyTab({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const importTracklist = useTracklistsStore((s) => s.importTracklist);
  const inTauri = tauri.isAvailable();

  const submit = async () => {
    setError(null);
    if (!url.trim()) return;
    if (!inTauri) {
      setError("Spotify scraping requires the Tauri desktop app. Use the File tab in dev mode.");
      return;
    }
    setLoading(true);
    try {
      const result = await tauri.importSpotifyUrl(url.trim());
      importTracklist(result.name, "spotify-url", result.tracks);
      onClose();
    } catch (e) {
      const msg = (e as { message?: string })?.message ?? String(e);
      setError(`Could not import: ${msg}. Try the File tab as a fallback.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="text-2xs tracking-widest uppercase text-text-faint mb-1.5 block">
          Public playlist URL
        </label>
        <Input
          placeholder="https://open.spotify.com/playlist/…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !loading && submit()}
          autoFocus
          disabled={loading}
        />
        <p className="text-2xs text-text-muted mt-1.5 leading-relaxed">
          We scrape the public playlist page — no Spotify account needed. Private and
          collaborative playlists are not supported.
        </p>
      </div>
      {!inTauri && (
        <div className="rounded-lg border border-warning/20 bg-warning-subtle px-3 py-2 text-2xs text-warning">
          <span className="tracking-wider uppercase font-medium">Dev mode</span> — Spotify scraping
          runs in the Rust backend. Launch with <code className="font-mono">pnpm tauri dev</code>{" "}
          or use the File tab here.
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-2xs text-danger">
          {error}
        </div>
      )}
      <div className="flex justify-end pt-2">
        <Button variant="primary" size="md" disabled={!url.trim() || loading} onClick={submit}>
          {loading ? "Scraping…" : "Import"}
        </Button>
      </div>
    </div>
  );
}

function FileTab({ onClose }: { onClose: () => void }) {
  const [parsed, setParsed] = useState<{ name: string; result: ImportResult } | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const importTracklist = useTracklistsStore((s) => s.importTracklist);

  const handleFile = useCallback(async (file: File) => {
    setError(null);
    try {
      const text = await file.text();
      const result = detectAndParse(text);
      if (result.tracks.length === 0) {
        setError(
          result.warnings.length
            ? result.warnings[0]
            : "No tracks found. Check the file structure or try the Manual tab."
        );
        return;
      }
      const proposedName = file.name.replace(/\.[^.]+$/, "");
      setParsed({ name: proposedName, result });
      setName(proposedName);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to read file.");
    }
  }, []);

  const onDrop = useCallback(
    (files: File[]) => {
      const f = files[0];
      if (f) handleFile(f);
    },
    [handleFile]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "text/csv": [".csv"], "text/plain": [".txt", ".m3u"] },
    multiple: false,
  });

  const submit = () => {
    if (!parsed) return;
    importTracklist(name || parsed.name, parsed.result.source, parsed.result.tracks);
    onClose();
  };

  if (!parsed) {
    return (
      <div className="space-y-4">
        <div
          {...getRootProps()}
          className={cn(
            "rounded-lg border border-dashed bg-bg-subtle px-6 py-10 text-center cursor-pointer transition-colors",
            isDragActive ? "border-accent/60 bg-accent-subtle" : "border-line hover:border-line-strong"
          )}
        >
          <input {...getInputProps()} />
          <FileUp className="h-5 w-5 text-text-faint mx-auto mb-2" />
          <p className="text-sm text-text mb-1">
            {isDragActive ? "Drop to import" : "Drop a CSV here or click to choose"}
          </p>
          <p className="text-2xs text-text-muted">
            Exportify · Chosic · TuneMyMusic · Soundiiz · plain text auto-detected
          </p>
        </div>
        {error && (
          <div className="rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-2xs text-danger">
            {error}
          </div>
        )}
        <div className="rounded-lg border border-line-subtle bg-surface-raised/40 p-3">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-2xs tracking-widest uppercase text-text-faint">
              Tip — Export from Spotify
            </span>
          </div>
          <ol className="text-xs text-text-muted space-y-1 list-decimal list-inside">
            <li>
              Visit <span className="text-text">exportify.app</span> and sign in with Spotify
            </li>
            <li>
              Select your playlist and click <span className="text-text">Export</span>
            </li>
            <li>Drop the resulting CSV above</li>
          </ol>
          <button className="mt-2 inline-flex items-center gap-1 text-2xs text-accent hover:underline">
            Open exportify.app <ExternalLink className="h-2.5 w-2.5" />
          </button>
        </div>
      </div>
    );
  }

  const sample = parsed.result.tracks.slice(0, 5);
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-success/20 bg-success-subtle px-3 py-2 text-2xs text-success flex items-center gap-2">
        <FileCheck className="h-3 w-3" />
        Detected <span className="font-medium uppercase tracking-wider">{parsed.result.source}</span>{" "}
        · {parsed.result.tracks.length} tracks
        {parsed.result.skipped > 0 && (
          <span className="text-text-muted">· {parsed.result.skipped} skipped</span>
        )}
      </div>
      <div>
        <label className="text-2xs tracking-widest uppercase text-text-faint mb-1.5 block">
          Tracklist name
        </label>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label className="text-2xs tracking-widest uppercase text-text-faint mb-1.5 block">
          Preview
        </label>
        <div className="rounded-lg border border-line-subtle bg-surface divide-y divide-line-subtle text-xs">
          {sample.map((t, i) => (
            <div key={i} className="grid grid-cols-[24px_minmax(0,1.4fr)_minmax(0,1fr)_56px] gap-2 px-3 py-1.5 items-center">
              <span className="text-text-faint font-mono">
                {(i + 1).toString().padStart(2, "0")}
              </span>
              <span className="text-text font-medium truncate">{t.title}</span>
              <span className="text-text-muted truncate">{t.artist}</span>
              <span className="text-right text-text-subtle font-mono">
                {t.duration_sec ? `${Math.floor(t.duration_sec / 60)}:${(t.duration_sec % 60).toString().padStart(2, "0")}` : "—"}
              </span>
            </div>
          ))}
          {parsed.result.tracks.length > sample.length && (
            <div className="px-3 py-1.5 text-2xs text-text-faint">
              + {parsed.result.tracks.length - sample.length} more
            </div>
          )}
        </div>
      </div>
      <div className="flex justify-between items-center pt-2">
        <Button variant="ghost" size="sm" onClick={() => setParsed(null)}>
          Choose another file
        </Button>
        <Button variant="primary" size="md" onClick={submit} disabled={!name.trim()}>
          Create tracklist
        </Button>
      </div>
    </div>
  );
}

function ManualTab({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const create = useTracklistsStore((s) => s.createTracklist);
  const submit = () => {
    if (!name.trim()) return;
    create({ name, source: "manual" });
    onClose();
  };
  return (
    <div className="space-y-4">
      <div>
        <label className="text-2xs tracking-widest uppercase text-text-faint mb-1.5 block">
          Tracklist name
        </label>
        <Input
          placeholder="My set — Saturday"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          autoFocus
        />
      </div>
      <p className="text-sm text-text-muted">
        You'll be able to add tracks one by one from the table.
      </p>
      <div className="flex justify-end pt-2">
        <Button variant="primary" size="md" onClick={submit} disabled={!name.trim()}>
          Create
        </Button>
      </div>
    </div>
  );
}
