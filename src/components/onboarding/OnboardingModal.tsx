import { useState } from "react";
import {
  X,
  FileUp,
  Search,
  Download,
  ListMusic,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";

const STEPS = [
  {
    icon: FileUp,
    title: "Import a tracklist",
    body: "Drop a CSV from Exportify, paste a public Spotify playlist URL, or type tracks manually. SoundDL stores them as a tracklist you can come back to later.",
  },
  {
    icon: Search,
    title: "Match against YouTube & SoundCloud",
    body: "For each track, SoundDL searches both platforms in parallel and picks the best candidate by title overlap, artist match, and duration. Ambiguous matches surface a side-by-side review modal where you choose.",
  },
  {
    icon: Download,
    title: "Download as MP3 320 with metadata",
    body: "Tracks land in ~/Music/SoundDL/{Tracklist Name}/ as MP3 320 CBR with embedded title/artist/album tags. Use the Reveal in Finder button when done to drag them straight into Rekordbox.",
  },
  {
    icon: ListMusic,
    title: "Or merge into your Rekordbox tree",
    body: "If you'd rather classify in SoundDL, the Export view reads your real Rekordbox library directly from master.db. Drag downloads into existing playlists, click Export, and Rekordbox imports the merged XML into a separate read-only sidebar called rekordbox xml — your master Collection is never touched.",
  },
  {
    icon: ListMusic,
    title: "How Rekordbox imports the XML",
    body: "The rekordbox xml sidebar is hidden by default — turn it on once via Preferences → View → Layout → check rekordbox xml. The imported tree is read-only and lives next to Collection, not inside it. To actually use the tracks in your sets, drag them from rekordbox xml into Collection — that's the step where Rekordbox analyzes BPM/key.",
  },
];

/**
 * First-launch walkthrough. The flag `sounddl.onboarding.seen` lives in
 * localStorage so the modal only appears once per install. Re-openable any
 * time from Settings → About → "Show intro again".
 */
export function OnboardingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const isLast = step === STEPS.length - 1;
  const cur = STEPS[step];
  const Icon = cur.icon;

  const finish = () => {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("sounddl.onboarding.seen", "1");
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 backdrop-blur animate-fade-in">
      <div className="w-[680px] max-w-[92vw] glass border border-line rounded-2xl shadow-raised overflow-hidden">
        <div className="px-6 pt-6 pb-2 flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Logo className="h-5 w-5 text-accent" />
            <span className="text-sm font-semibold text-text">Welcome to SoundDL</span>
          </div>
          <button
            onClick={finish}
            className="text-text-muted hover:text-text rounded p-1 hover:bg-surface-raised"
            aria-label="Skip intro"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-8 py-6">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 rounded-lg bg-accent-subtle border border-accent/30 grid place-items-center shrink-0">
              <Icon className="h-5 w-5 text-accent" />
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              <div className="text-2xs tracking-widest uppercase text-text-faint mb-1">
                Step {step + 1} of {STEPS.length}
              </div>
              <h2 className="text-xl font-bold text-text leading-tight">{cur.title}</h2>
              <p className="mt-3 text-sm text-text-muted leading-relaxed">{cur.body}</p>
            </div>
          </div>
        </div>

        <div className="px-6 pb-5 pt-3 flex items-center gap-3 border-t border-line-subtle">
          <div className="flex items-center gap-1.5">
            {STEPS.map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                aria-label={`Go to step ${i + 1}`}
                className={
                  "h-1.5 rounded-full transition-all " +
                  (i === step ? "w-6 bg-accent" : "w-1.5 bg-line hover:bg-line-strong")
                }
              />
            ))}
          </div>
          <div className="flex-1" />
          <button
            onClick={finish}
            className="text-2xs tracking-wider uppercase text-text-muted hover:text-text focus-ring rounded"
          >
            Skip
          </button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
          >
            <ChevronLeft className="h-3 w-3" />
            Back
          </Button>
          {isLast ? (
            <Button variant="primary" size="md" onClick={finish}>
              Get started
              <ArrowRight className="h-3 w-3" />
            </Button>
          ) : (
            <Button variant="primary" size="md" onClick={() => setStep((s) => s + 1)}>
              Next
              <ChevronRight className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
