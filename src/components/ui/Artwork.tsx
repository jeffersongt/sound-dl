import { cn } from "@/lib/utils";
import { artGradient } from "@/lib/artwork";

export function Artwork({
  seed,
  size = 32,
  className,
  rounded = "rounded-md",
}: {
  seed: string;
  size?: number;
  className?: string;
  rounded?: string;
}) {
  return (
    <div
      className={cn("relative shrink-0 overflow-hidden", rounded, className)}
      style={{ width: size, height: size, background: artGradient(seed) }}
    >
      <div className="absolute inset-0 mix-blend-overlay opacity-30 pointer-events-none"
           style={{ backgroundImage: "radial-gradient(circle at 30% 25%, rgba(255,255,255,0.45) 0%, transparent 55%)" }} />
    </div>
  );
}
