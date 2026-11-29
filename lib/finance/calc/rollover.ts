type MonthBudget = { amountCents: number; rollover: boolean };
type PreviousMonthActual = { amountCents: number; spentCents: number };

/**
 * One-month spill-over, computed on read rather than stored: if rollover is
 * on and last month's budget went unspent, the leftover adds to this
 * month's limit. A leftover never carries more than one month forward —
 * last month's own effective limit already included any spill-over from
 * the month before it, so this never needs to look back further.
 */
export function effectiveBudgetCents(thisMonth: MonthBudget, previousMonth: PreviousMonthActual | null): number {
  if (!thisMonth.rollover || !previousMonth) return thisMonth.amountCents;

  const leftover = Math.max(0, previousMonth.amountCents - previousMonth.spentCents);
  return thisMonth.amountCents + leftover;
}
