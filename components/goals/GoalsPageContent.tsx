"use client";

import { Plus } from "lucide-react";
import { useRef, useState } from "react";

import { GlassButton } from "@/components/glass";
import { GoalDetailSheet } from "@/components/goals/GoalDetailSheet";
import { GoalFormDialog } from "@/components/goals/GoalFormDialog";
import { GoalsList } from "@/components/goals/GoalsList";
import { useRegisterCreateAction } from "@/components/layout/CreateActionProvider";
import { computeGoalPercent } from "@/lib/goals/progress";
import type { GoalWithLinks } from "@/types/goals";

/**
 * No local mirror of `initialGoals` — every mutation goes through a plain
 * Server Action + `revalidatePath` (F4 plan: goals don't get the
 * TanStack Query optimistic treatment habit check-in does), so the fresh
 * prop IS the current truth on the next render. Only `selectedGoalId`
 * (which sheet is open) is real client UI state.
 */
export function GoalsPageContent({ initialGoals }: { initialGoals: GoalWithLinks[] }) {
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  // The page's "+" (Fab / header) opens the same form as this page's own button.
  const newGoalRef = useRef<HTMLButtonElement>(null);
  useRegisterCreateAction("Nový cieľ", () => newGoalRef.current?.click());

  const percentByGoalId = Object.fromEntries(initialGoals.map((goal) => [goal.id, computeGoalPercent(goal)]));
  const selectedGoal = initialGoals.find((goal) => goal.id === selectedGoalId) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <GoalFormDialog
          trigger={
            <GlassButton ref={newGoalRef} type="button">
              <Plus className="size-4" aria-hidden />
              Nový cieľ
            </GlassButton>
          }
        />
      </div>

      <GoalsList goals={initialGoals} percentByGoalId={percentByGoalId} onOpen={setSelectedGoalId} />

      {selectedGoal && (
        <GoalDetailSheet
          goal={selectedGoal}
          percent={percentByGoalId[selectedGoal.id] ?? 0}
          open={selectedGoalId !== null}
          onOpenChange={(open) => !open && setSelectedGoalId(null)}
        />
      )}
    </div>
  );
}
