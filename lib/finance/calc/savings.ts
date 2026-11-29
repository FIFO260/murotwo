import { daysBetweenISO } from "@/lib/dates";

// Savings goals (F6 A5): pure progress math. A contribution is a signed
// amount (negative = withdrawal); whether it also moved money between
// accounts doesn't matter here.

export type SavingsStatus = "reached" | "on_track" | "slightly_behind" | "behind" | "overdue" | "no_deadline";

/** Net saved so far — withdrawals included, never below zero. */
export function savedCents(contributions: { amountCents: number }[]): number {
  return Math.max(0, contributions.reduce((sum, contribution) => sum + contribution.amountCents, 0));
}

/**
 * Months still open for contributions, counting the current one: on 24. 11.
 * with a deadline of 31. 12. that's November and December → 2. A deadline in
 * the current month → 1; a past deadline → 0.
 */
export function monthsLeft(todayISO: string, targetISO: string): number {
  if (targetISO < todayISO) return 0;
  const [ty, tm] = todayISO.split("-").map(Number);
  const [gy, gm] = targetISO.split("-").map(Number);
  return gy * 12 + gm - (ty * 12 + tm) + 1;
}

/**
 * "Koľko mesačne": what's left spread evenly over the open months, rounded
 * up to whole euros — a sum to actually set aside, not "472,23 €" (shape
 * review). No deadline or nothing left → null; a past deadline → the whole
 * rest at once, exact.
 */
export function requiredMonthlyCents(remainingCents: number, todayISO: string, targetISO: string | null): number | null {
  if (targetISO === null || remainingCents <= 0) return null;
  const months = monthsLeft(todayISO, targetISO);
  return months === 0 ? remainingCents : Math.ceil(remainingCents / months / 100) * 100;
}

/** Where a straight line from the start date to the deadline says the goal should be today. */
export function expectedByNowCents(targetCents: number, startISO: string, targetISO: string, todayISO: string): number {
  const total = daysBetweenISO(startISO, targetISO);
  if (total <= 0) return targetCents;
  const elapsed = Math.min(Math.max(daysBetweenISO(startISO, todayISO), 0), total);
  return Math.round((targetCents * elapsed) / total);
}

/** On track = at least the straight-line amount; within 80 % of it = slightly behind. */
export function savingsStatus(goal: {
  targetCents: number;
  savedCents: number;
  startISO: string;
  targetISO: string | null;
  todayISO: string;
}): SavingsStatus {
  if (goal.savedCents >= goal.targetCents) return "reached";
  if (goal.targetISO === null) return "no_deadline";
  if (goal.targetISO < goal.todayISO) return "overdue";
  const expected = expectedByNowCents(goal.targetCents, goal.startISO, goal.targetISO, goal.todayISO);
  if (expected <= 0 || goal.savedCents >= expected) return "on_track";
  return goal.savedCents >= expected * 0.8 ? "slightly_behind" : "behind";
}

export function savingsStatusTone(status: SavingsStatus): "positive" | "warning" | "negative" | "neutral" {
  if (status === "reached" || status === "on_track") return "positive";
  if (status === "slightly_behind") return "warning";
  if (status === "behind" || status === "overdue") return "negative";
  return "neutral";
}

/**
 * The stored status after a contribution changes the total: active ↔ reached
 * follows the target; archived is the person's choice and never changes here.
 */
export function nextSavingsGoalStatus(
  status: "active" | "reached" | "archived",
  savedCentsNow: number,
  targetCents: number,
): "active" | "reached" | "archived" {
  if (status === "archived") return status;
  return savedCentsNow >= targetCents ? "reached" : "active";
}

export const SAVINGS_STATUS_LABELS: Record<SavingsStatus, string> = {
  reached: "Dosiahnuté",
  on_track: "Podľa plánu",
  slightly_behind: "Mierne pozadu",
  behind: "Pozadu",
  overdue: "Po termíne",
  no_deadline: "Bez termínu",
};

/**
 * The `savings` ratio for a linked goal (F4 progress): saved over target
 * across its savings goals, each capped at its own target so one overshoot
 * can't hide another goal's gap. No linked savings goal → null (category absent).
 */
export function savingsGoalsRatio(goals: { targetCents: number; savedCents: number }[]): number | null {
  if (goals.length === 0) return null;
  const target = goals.reduce((sum, goal) => sum + goal.targetCents, 0);
  const saved = goals.reduce((sum, goal) => sum + Math.min(goal.savedCents, goal.targetCents), 0);
  return target === 0 ? null : saved / target;
}
