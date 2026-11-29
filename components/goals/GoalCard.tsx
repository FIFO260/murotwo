import { GlassBadge, GlassCard, ProgressRing } from "@/components/glass";
import { GoalAreaBadge } from "@/components/goals/GoalAreaBadge";
import { GoalIcon } from "@/components/goals/GoalIcon";
import { formatIsoDate } from "@/lib/format";
import type { Goal } from "@/types/goals";

export function GoalCard({ goal, percent, onOpen }: { goal: Goal; percent: number; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="block w-full text-left">
      <GlassCard className="flex items-center gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-glass-sm border"
          style={{ borderColor: `${goal.color}59`, color: goal.color }}
        >
          <GoalIcon name={goal.icon} className="size-5" />
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-text-primary">{goal.name}</span>
            {goal.status === "completed" && <GlassBadge tone="positive">Splnené</GlassBadge>}
            {goal.status === "archived" && <GlassBadge>Archivované</GlassBadge>}
          </div>
          <div className="flex items-center gap-2">
            <GoalAreaBadge area={goal.area} color={goal.color} />
            <span className="text-xs text-text-muted">
              {goal.deadline ? formatIsoDate(goal.deadline) : "Bez termínu"}
            </span>
          </div>
        </div>

        <ProgressRing value={percent} size={56} />
      </GlassCard>
    </button>
  );
}
