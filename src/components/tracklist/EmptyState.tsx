import { AudioLines, FileUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function NoTracklistSelected({ onImport }: { onImport: () => void }) {
  return (
    <div className="flex-1 grid place-items-center p-8 relative overflow-hidden bg-bg">
      <WavefieldBg />
      <div className="relative text-center max-w-md">
        <div className="text-2xs tracking-widest uppercase text-text-faint mb-3">
          v0.1 · MAY 2026
        </div>
        <h2 className="text-3xl font-bold text-text leading-tight">
          Prep your library.
          <br />
          Play your set.
        </h2>
        <p className="mt-3 text-sm text-text-muted leading-relaxed max-w-sm mx-auto">
          SoundDL imports tracklists from Spotify URLs, CSV exports, or manual entry, finds the
          highest-quality source, and drops MP3s straight into your Rekordbox library.
        </p>
        <div className="mt-5 inline-flex items-center gap-2">
          <Button variant="secondary" size="md" onClick={onImport}>
            <FileUp className="h-3.5 w-3.5" />
            Import tracklist
          </Button>
        </div>
        <div className="mt-8 flex items-center justify-center gap-6 text-2xs tracking-widest uppercase text-text-faint">
          <Step n={1}>Import</Step>
          <Step n={2}>Match</Step>
          <Step n={3}>Download</Step>
          <Step n={4}>Export</Step>
        </div>
      </div>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono text-text-subtle">{n.toString().padStart(2, "0")}</span>
      <span>{children}</span>
    </span>
  );
}

function WavefieldBg() {
  return (
    <div aria-hidden className="absolute inset-0 pointer-events-none opacity-[0.06] animate-bg-drift">
      <svg className="w-full h-full" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: 14 }).map((_, i) => (
          <path
            key={i}
            d={`M0 ${100 + i * 50} Q 300 ${50 + i * 50}, 600 ${100 + i * 50} T 1200 ${100 + i * 50}`}
            stroke="#C084FC"
            strokeWidth="1"
            fill="none"
          />
        ))}
      </svg>
    </div>
  );
}

export function EmptyTracklist({
  name,
  onAddTrack,
  onImport,
}: {
  name: string;
  onAddTrack: () => void;
  onImport: () => void;
}) {
  return (
    <div className="flex-1 grid place-items-center p-10 text-center bg-bg">
      <div>
        <div className="mx-auto h-10 w-10 rounded-lg border border-dashed border-line grid place-items-center mb-3">
          <AudioLines className="h-4 w-4 text-text-faint" />
        </div>
        <h3 className="text-md font-medium text-text mb-1">{name} is empty</h3>
        <p className="text-sm text-text-muted mb-4">Add tracks manually or import from a file.</p>
        <div className="flex items-center justify-center gap-2">
          <Button variant="primary" size="sm" onClick={onAddTrack}>
            <Plus className="h-3 w-3" />
            Add track
          </Button>
          <Button variant="secondary" size="sm" onClick={onImport}>
            <FileUp className="h-3 w-3" />
            Import
          </Button>
        </div>
      </div>
    </div>
  );
}
