/** Neutral info, not a status — no color, just the "x/y" count. Rendered only when a task actually has subtasks. */
export function SubtaskProgressBadge({ done, total }: { done: number; total: number }) {
  return (
    <span className="text-[11.5px] tabular-nums text-text-muted">
      {done}/{total}
    </span>
  );
}
