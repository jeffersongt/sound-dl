import { cn } from "@/lib/utils";
import { clampPercent } from "@/lib/format";

export function Progress({
  value,
  className,
  indeterminate,
}: {
  value?: number;
  className?: string;
  indeterminate?: boolean;
}) {
  const pct = clampPercent(value);
  return (
    <div
      className={cn(
        "relative h-1 w-full overflow-hidden rounded-full bg-surface-muted",
        className
      )}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={pct}
    >
      {indeterminate ? (
        <div className="absolute inset-y-0 -left-1/3 w-1/3 rounded-full bg-accent animate-[shimmer_1.4s_linear_infinite]" />
      ) : (
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300"
          style={{ width: `${pct * 100}%` }}
        />
      )}
    </div>
  );
}
