import { cn } from "@/lib/utils";

type ProgressBarProps = {
  /** 0-100 */
  value: number;
  tone?: "accent" | "positive" | "negative" | "warning";
  className?: string;
  /** Accessible name — what the bar measures, when nothing nearby labels it. */
  label?: string;
};

const toneClasses: Record<NonNullable<ProgressBarProps["tone"]>, string> = {
  accent: "bg-accent",
  positive: "bg-positive",
  negative: "bg-negative",
  warning: "bg-warning",
};

export function ProgressBar({ value, tone = "accent", className, label }: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-[var(--glass-subtle-bg)]", className)}
    >
      <div
        className={cn("h-full rounded-full", toneClasses[tone])}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
