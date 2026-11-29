import { ChevronRight, Target } from "lucide-react";

import { EmptyState } from "@/components/glass";
import { GoalCard } from "@/components/goals/GoalCard";
import type { Goal } from "@/types/goals";

type GoalsListProps = {
  goals: Goal[];
  percentByGoalId: Record<string, number>;
  onOpen: (goalId: string) => void;
};

function GoalCards({ goals, percentByGoalId, onOpen }: GoalsListProps) {
  return (
    <ul className="flex flex-col gap-3">
      {goals.map((goal) => (
        <li key={goal.id}>
          <GoalCard goal={goal} percent={percentByGoalId[goal.id] ?? 0} onOpen={() => onOpen(goal.id)} />
        </li>
      ))}
    </ul>
  );
}

/** Finished goals stay one click away but out of the way — native <details>, so it's keyboard- and screen-reader-ready for free. */
function CollapsedGroup({ title, ...props }: GoalsListProps & { title: string }) {
  if (props.goals.length === 0) return null;
  return (
    <details className="group">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-glass-sm py-1 text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
        {title}
        <span className="tabular-nums text-text-muted">({props.goals.length})</span>
      </summary>
      <div className="mt-3">
        <GoalCards {...props} />
      </div>
    </details>
  );
}

export function GoalsList({ goals, percentByGoalId, onOpen }: GoalsListProps) {
  if (goals.length === 0) {
    return (
      <EmptyState
        icon={Target}
        title="Zatiaľ žiadne ciele"
        description="Pridaj cieľ a prepoj s ním návyky, úlohy alebo míľniky — progres sa spočíta sám."
      />
    );
  }

  const active = goals.filter((goal) => goal.status === "active");
  const completed = goals.filter((goal) => goal.status === "completed");
  const archived = goals.filter((goal) => goal.status === "archived");
  const shared = { percentByGoalId, onOpen };

  return (
    <div className="flex flex-col gap-4">
      {active.length > 0 ? (
        <GoalCards goals={active} {...shared} />
      ) : (
        <p className="text-sm text-text-muted">Žiadne aktívne ciele.</p>
      )}
      <CollapsedGroup title="Splnené" goals={completed} {...shared} />
      <CollapsedGroup title="Archivované" goals={archived} {...shared} />
    </div>
  );
}
