// Savings and investment plan (F6 A8): split the monthly amount by
// allocation, compare a month's plan with what really happened, and project
// the plan forward. Pure; cents in, cents out.

export const SCENARIO_SPREAD_BP = 300; // ±3 p.b. around each item's expected return

/** Default expected return offered for a new row (the owner, 25. 11. 2026): the plan's rate for investments, this for savings. */
export const DEFAULT_INVESTMENT_RETURN_BP = 700;
export const DEFAULT_SAVINGS_RETURN_BP = 250;

/** Splits `totalCents` by basis points so the parts add up exactly (largest remainder). */
export function splitByBasisPoints(totalCents: number, basisPoints: number[]): number[] {
  const exact = basisPoints.map((bp) => (totalCents * bp) / 10000);
  const parts = exact.map(Math.floor);
  const target = Math.round((totalCents * basisPoints.reduce((sum, bp) => sum + bp, 0)) / 10000);
  let missing = target - parts.reduce((sum, part) => sum + part, 0);
  const order = exact.map((value, index) => ({ index, remainder: value - Math.floor(value) })).sort((a, b) => b.remainder - a.remainder);
  for (const { index } of order) {
    if (missing <= 0) break;
    parts[index] += 1;
    missing -= 1;
  }
  return parts;
}

export type PlanItemStatus = { plannedCents: number; actualCents: number; missingCents: number; done: boolean };

/** A month's item: done when what went in (buys, contributions, deposits — net) reaches the plan. */
export function planItemStatus(plannedCents: number, actualCents: number): PlanItemStatus {
  const missing = Math.max(0, plannedCents - actualCents);
  return { plannedCents, actualCents, missingCents: missing, done: missing === 0 };
}

export type ProjectionPoint = { month: number; investedCents: number; pessimisticCents: number; expectedCents: number; optimisticCents: number };

/**
 * Month by month: each item gets its monthly part at the start of the month
 * and grows at its own expected return (compounded monthly); pessimistic and
 * optimistic shift every rate by ∓3 p.b. (never below 0). An orientation, not
 * a promise — floats inside, cents out.
 */
export function projectPlan(items: { monthlyCents: number; annualReturnBp: number }[], months: number): ProjectionPoint[] {
  const monthlyRate = (bp: number) => Math.pow(1 + Math.max(0, bp) / 10000, 1 / 12) - 1;
  const balances = { pessimistic: items.map(() => 0), expected: items.map(() => 0), optimistic: items.map(() => 0) };
  const shifts = { pessimistic: -SCENARIO_SPREAD_BP, expected: 0, optimistic: SCENARIO_SPREAD_BP };
  const points: ProjectionPoint[] = [];
  let invested = 0;
  for (let month = 1; month <= months; month += 1) {
    invested += items.reduce((sum, item) => sum + item.monthlyCents, 0);
    for (const scenario of ["pessimistic", "expected", "optimistic"] as const) {
      items.forEach((item, index) => {
        const rate = monthlyRate(item.annualReturnBp + shifts[scenario]);
        balances[scenario][index] = (balances[scenario][index] + item.monthlyCents) * (1 + rate);
      });
    }
    const total = (scenario: keyof typeof balances) => Math.round(balances[scenario].reduce((sum, value) => sum + value, 0));
    points.push({
      month,
      investedCents: invested,
      pessimisticCents: total("pessimistic"),
      expectedCents: total("expected"),
      optimisticCents: total("optimistic"),
    });
  }
  return points;
}

/** Sum of basis points; the page warns "Plán má len X %" when it isn't 10000 (a target was deleted). */
export function allocationTotalBp(allocations: { percentBp: number }[]): number {
  return allocations.reduce((sum, allocation) => sum + allocation.percentBp, 0);
}

export type PlanTradeInput = {
  assetId: string;
  type: string;
  date: string;
  amountEurCents: number;
  feeEurCents: number;
  /** The opening position ("Už ho vlastníš?") — money already there, not this month's saving. */
  opening?: boolean;
};
export type PlanContributionInput = { savingsGoalId: string; date: string; amountCents: number };

/**
 * What really went in during `monthISO` ("YYYY-MM-01"), per target key
 * ("asset:<id>" / "goal:<id>"): buys with their fee and Portu contributions
 * minus withdrawals; sales don't count against the plan, nor does an opening
 * position. Savings deposits minus withdrawals.
 */
export function planActuals(monthISO: string, trades: PlanTradeInput[], contributions: PlanContributionInput[]): Map<string, number> {
  const month = monthISO.slice(0, 7);
  const actual = new Map<string, number>();
  const add = (key: string, cents: number) => actual.set(key, (actual.get(key) ?? 0) + cents);
  for (const trade of trades) {
    if (trade.date.slice(0, 7) !== month || trade.opening) continue;
    if (trade.type === "buy") add(`asset:${trade.assetId}`, trade.amountEurCents + trade.feeEurCents);
    else if (trade.type === "contribution") add(`asset:${trade.assetId}`, trade.amountEurCents);
    else if (trade.type === "withdrawal") add(`asset:${trade.assetId}`, -trade.amountEurCents);
  }
  for (const contribution of contributions) {
    if (contribution.date.slice(0, 7) === month) add(`goal:${contribution.savingsGoalId}`, contribution.amountCents);
  }
  return actual;
}
