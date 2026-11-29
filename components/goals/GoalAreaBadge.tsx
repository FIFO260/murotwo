import { GOAL_AREA_LABELS_SK, type GoalArea } from "@/lib/goals/areas";

/**
 * Border-only, like every other arbitrary-color chip in F4 (Same-Hue-On-
 * Itself Trap) — not GlassBadge's `tone` prop, which only covers the 4
 * fixed semantic colors, not a goal's own chosen color. The text stays
 * neutral: in the goal's own color it measured 4.42–4.52:1 at 12px for
 * the default #7c5cff, below AA in two themes, and any darker color the owner
 * picks would be worse (F4 audit).
 */
export function GoalAreaBadge({ area, color }: { area: GoalArea; color: string }) {
  return (
    <span
      className="inline-flex w-fit items-center rounded-glass-sm border bg-[var(--glass-solid-bg)] px-2.5 py-1 text-xs font-medium text-text-secondary"
      style={{ borderColor: `${color}8c` }}
    >
      {GOAL_AREA_LABELS_SK[area]}
    </span>
  );
}
