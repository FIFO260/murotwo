"use client";

import { CheckSquare, Flame, Pencil, PiggyBank } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import {
  GlassButton,
  GlassSheet,
  GlassSheetContent,
  GlassSheetTitle,
  ProgressRing,
} from "@/components/glass";
import { GoalAreaBadge } from "@/components/goals/GoalAreaBadge";
import { GoalFormDialog } from "@/components/goals/GoalFormDialog";
import { GoalIcon } from "@/components/goals/GoalIcon";
import { GoalWeightsEditor } from "@/components/goals/GoalWeightsEditor";
import { MilestoneTimeline } from "@/components/goals/MilestoneTimeline";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { formatEurCents } from "@/lib/money";
import { setGoalWeights } from "@/lib/goals/actions";
import { computeGoalPercent } from "@/lib/goals/progress";
import { createMilestone, deleteMilestone, toggleMilestone } from "@/lib/goals/milestones/actions";
import type { GoalProgressWeights } from "@/lib/goals/calc/progress";
import type { GoalWithLinks } from "@/types/goals";

export function GoalDetailSheet({
  goal,
  percent,
  open,
  onOpenChange,
}: {
  goal: GoalWithLinks;
  percent: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  // Local-only preview so the ring responds while typing in
  // GoalWeightsEditor, without waiting on a round trip per keystroke —
  // the one exception to this component's otherwise prop-driven data (see
  // GoalsPageContent.tsx). Reset whenever a different goal is opened.
  const [weightsOverride, setWeightsOverride] = useState<GoalProgressWeights | null | undefined>(undefined);
  const [openGoalId, setOpenGoalId] = useState(goal.id);
  if (openGoalId !== goal.id) {
    setOpenGoalId(goal.id);
    setWeightsOverride(undefined);
  }

  const { run: runToggleMilestone } = useServerAction(toggleMilestone);
  const { run: runCreateMilestone } = useServerAction(createMilestone);
  const { run: runDeleteMilestone } = useServerAction(deleteMilestone);
  const { run: runSetWeights } = useServerAction(setGoalWeights);

  const displayedPercent =
    weightsOverride === undefined ? percent : computeGoalPercent({ ...goal, progressWeights: weightsOverride });

  const linkedCategories: (keyof GoalProgressWeights)[] = [
    goal.milestones.length > 0 ? "milestones" : null,
    goal.linkedTasks.length > 0 ? "tasks" : null,
    goal.linkedHabits.length > 0 ? "habits" : null,
    goal.linkedSavings.length > 0 ? "savings" : null,
  ].filter((category): category is keyof GoalProgressWeights => category !== null);

  return (
    <GlassSheet open={open} onOpenChange={onOpenChange}>
      <GlassSheetContent side="responsive" className="flex flex-col gap-5 overflow-y-auto">
        {/* pr-10 keeps the edit button clear of the sheet close button (top-right). */}
        <div className="flex items-center gap-3 pr-10">
          <span
            className="flex size-11 shrink-0 items-center justify-center rounded-glass-sm border"
            style={{ borderColor: `${goal.color}59`, color: goal.color }}
          >
            <GoalIcon name={goal.icon} className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <GlassSheetTitle className="truncate text-base font-semibold text-text-primary">
              {goal.name}
            </GlassSheetTitle>
            <GoalAreaBadge area={goal.area} color={goal.color} />
          </div>
          <GoalFormDialog
            goal={goal}
            trigger={
              <GlassButton type="button" variant="ghost" className="ml-auto">
                <Pencil className="size-4" aria-hidden />
                <span className="sr-only">Upraviť cieľ</span>
              </GlassButton>
            }
          />
        </div>

        {goal.description && <p className="text-sm text-text-secondary">{goal.description}</p>}

        <div className="flex items-center gap-4">
          <ProgressRing value={displayedPercent} size={96} />
          <p className="text-xs text-text-muted">
            {goal.progressMode === "auto" ? "Automatický progres" : "Manuálny progres"}
          </p>
        </div>

        <div>
          <p className="mb-2 text-xs text-text-muted">Míľniky</p>
          <MilestoneTimeline
            milestones={goal.milestones}
            onToggle={(id) => runToggleMilestone({ id })}
            onAdd={(title, dueDate) => runCreateMilestone({ goalId: goal.id, title, dueDate: dueDate ?? undefined })}
            onDelete={(id) => runDeleteMilestone({ id })}
          />
        </div>

        {(goal.linkedTasks.length > 0 || goal.linkedHabits.length > 0 || goal.linkedSavings.length > 0) && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-text-muted">Prepojené</p>
            {goal.linkedTasks.map((task) => (
              <div key={task.id} className="flex items-center gap-2 text-sm text-text-secondary">
                <CheckSquare
                  className={`size-4 ${task.status === "done" ? "text-positive" : "text-text-muted"}`}
                  aria-hidden
                />
                <span className={task.status === "done" ? "text-text-muted line-through" : undefined}>
                  {task.title}
                </span>
              </div>
            ))}
            {goal.linkedHabits.map((habit) => (
              <div key={habit.id} className="flex items-center gap-2 text-sm text-text-secondary">
                <Flame className="size-4 text-text-muted" aria-hidden />
                <span>{habit.name}</span>
                <span className="ml-auto tabular-nums text-text-muted">{habit.adherencePercent} %</span>
              </div>
            ))}
            {goal.linkedSavings.map((savings) => (
              <Link
                key={savings.id}
                href="/financie/sporenie"
                className="flex items-center gap-2 rounded-sm text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <PiggyBank className="size-4 text-text-muted" aria-hidden />
                <span>{savings.name}</span>
                <span className="ml-auto tabular-nums text-text-muted">
                  {formatEurCents(savings.savedCents)} z {formatEurCents(savings.targetCents)}
                </span>
              </Link>
            ))}
          </div>
        )}

        {goal.progressMode === "auto" && linkedCategories.length > 1 && (
          <GoalWeightsEditor
            categories={linkedCategories}
            weights={goal.progressWeights}
            onPreview={setWeightsOverride}
            onCommit={(weights) => runSetWeights({ id: goal.id, weights })}
          />
        )}
      </GlassSheetContent>
    </GlassSheet>
  );
}
