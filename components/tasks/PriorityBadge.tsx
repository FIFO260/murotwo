import type { TaskPriority } from "@/lib/tasks/schemas";
import { cn } from "@/lib/utils";

export const PRIORITY_LABELS: Record<TaskPriority, string> = { P1: "P1", P2: "P2", P3: "P3", P4: "P4" };

/**
 * P1 negative / P2 warning: genuinely urgent, borrows the same semantic
 * tone used everywhere else for "late"/"over limit". P3 is a *muted*
 * accent border, not the full --accent fill — a full accent fill here
 * competed visually with the active view tab and primary buttons
 * (confirmed at /impeccable shape). P4 is neutral glass-strong, no color
 * at all. Color only ever lives on the border per the Same-Hue-On-Itself
 * Trap — text stays neutral.
 */
export const PRIORITY_CLASSES: Record<TaskPriority, string> = {
  P1: "border border-negative/40 bg-[var(--glass-solid-bg)] text-negative",
  P2: "border border-warning/40 bg-[var(--glass-solid-bg)] text-warning",
  P3: "border border-accent/45 bg-[var(--glass-solid-bg)] text-text-secondary",
  P4: "border border-white/10 bg-[var(--glass-strong-bg)] text-text-muted",
};

export function PriorityBadge({ priority, className }: { priority: TaskPriority; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-glass-sm px-2 py-0.5 text-[11px] font-semibold",
        PRIORITY_CLASSES[priority],
        className,
      )}
    >
      {PRIORITY_LABELS[priority]}
    </span>
  );
}
