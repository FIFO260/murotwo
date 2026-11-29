import "server-only";

import { savedCents } from "@/lib/finance/calc/savings";
import { toLocalISODateFromInstant } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { LinkedSavingsSummary } from "@/types/goals";

const GOAL_COLUMNS = "id, name, icon, target_cents, target_date, account_id, goal_id, status, created_at";
const CONTRIBUTION_COLUMNS = "id, savings_goal_id, amount_cents, date, note, transaction_id";

export type SavingsContributionView = {
  id: string;
  amountCents: number;
  date: string;
  note: string | null;
  /** Recorded together with a transfer between accounts (deleting it removes both legs). */
  transfer: boolean;
};

export type SavingsGoalView = {
  id: string;
  name: string;
  icon: string;
  targetCents: number;
  targetDate: string | null;
  /** null = earmarked: the money stays on the current account, nothing moves. */
  accountId: string | null;
  goalId: string | null;
  status: "active" | "reached" | "archived";
  /** Local date the goal was created — where the straight on-track line starts. */
  startISO: string;
  contributions: SavingsContributionView[];
};

/** Active and reached savings goals with all their contributions (archived ones stay out). */
export async function getSavingsGoals(): Promise<SavingsGoalView[]> {
  const supabase = await createClient();
  const [goals, contributions] = await Promise.all([
    supabase.from("savings_goals").select(GOAL_COLUMNS).neq("status", "archived").order("created_at"),
    supabase.from("savings_contributions").select(CONTRIBUTION_COLUMNS).order("date").order("created_at"),
  ]);
  if (goals.error) throw goals.error;
  if (contributions.error) throw contributions.error;

  return goals.data.map((goal) => ({
    id: goal.id,
    name: goal.name,
    icon: goal.icon ?? "PiggyBank",
    targetCents: goal.target_cents,
    targetDate: goal.target_date,
    accountId: goal.account_id,
    goalId: goal.goal_id,
    status: goal.status as SavingsGoalView["status"],
    startISO: toLocalISODateFromInstant(goal.created_at),
    contributions: contributions.data
      .filter((contribution) => contribution.savings_goal_id === goal.id)
      .map((contribution) => ({
        id: contribution.id,
        amountCents: contribution.amount_cents,
        date: contribution.date,
        note: contribution.note,
        transfer: contribution.transaction_id !== null,
      })),
  }));
}

/** For goal progress (lib/goals/queries.ts): non-archived savings goals grouped by the goal they count toward. */
export async function getLinkedSavingsByGoalId(): Promise<Map<string, LinkedSavingsSummary[]>> {
  const goals = await getSavingsGoals();
  const byGoal = new Map<string, LinkedSavingsSummary[]>();
  for (const goal of goals) {
    if (!goal.goalId) continue;
    const summary = { id: goal.id, name: goal.name, targetCents: goal.targetCents, savedCents: savedCents(goal.contributions) };
    byGoal.set(goal.goalId, [...(byGoal.get(goal.goalId) ?? []), summary]);
  }
  return byGoal;
}
