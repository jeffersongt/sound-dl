import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-2xs font-medium tracking-wider uppercase",
  {
    variants: {
      tone: {
        neutral: "bg-surface-raised text-text-muted border border-line",
        accent: "bg-accent-subtle text-accent border border-accent/20",
        success: "bg-success-subtle text-success border border-success/20",
        warning: "bg-warning-subtle text-warning border border-warning/20",
        danger: "bg-danger-bg text-danger border border-danger-border",
        ghost: "text-text-subtle",
      },
    },
    defaultVariants: { tone: "neutral" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
