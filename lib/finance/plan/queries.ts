import "server-only";

import { nextMonthISO } from "@/lib/dates";
import { allocationTotalBp, planActuals, planItemStatus, splitByBasisPoints, type PlanItemStatus } from "@/lib/finance/calc/plan";
import { OPENING_NOTE } from "@/lib/finance/calc/portfolio";
import { createClient } from "@/lib/supabase/server";

const PLAN_COLUMNS = "id, monthly_cents, expected_return_bp, horizon_years";
const ALLOCATION_COLUMNS = "id, asset_id, savings_goal_id, percent_bp, expected_return_bp";

export type PlanTarget = {
  /** "asset:<id>" or "goal:<id>". */
  key: string;
  kind: "asset" | "goal";
  id: string;
  label: string;
  /** For an asset: managed (Portu) opens the contribution form, the rest the trade form. */
  managed: boolean;
};

export type PlanRow = {
  target: PlanTarget;
  percentBp: number;
  expectedReturnBp: number;
  status: PlanItemStatus;
};

export type PlanData = {
  plan: { monthlyCents: number; horizonYears: number; defaultReturnBp: number } | null;
  rows: PlanRow[];
  totalBp: number;
  /** Everything a row can point at: non-archived assets and active/reached savings goals. */
  targets: PlanTarget[];
};

export async function getPlanData(monthISO: string): Promise<PlanData> {
  const supabase = await createClient();
  const nextMonth = nextMonthISO(monthISO);
  const [plan, assets, goals, trades, contributions] = await Promise.all([
    supabase
      .from("investment_plans")
      .select(PLAN_COLUMNS)
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("assets").select("id, symbol, name, kind").eq("archived", false).order("created_at"),
    supabase.from("savings_goals").select("id, name").neq("status", "archived").order("created_at"),
    supabase
      .from("investment_transactions")
      .select("asset_id, type, date, amount_eur_cents, fee_eur_cents, note")
      .gte("date", monthISO)
      .lt("date", nextMonth),
    supabase
      .from("savings_contributions")
      .select("savings_goal_id, date, amount_cents")
      .gte("date", monthISO)
      .lt("date", nextMonth),
  ]);
  if (plan.error) throw plan.error;
  if (assets.error) throw assets.error;
  if (goals.error) throw goals.error;
  if (trades.error) throw trades.error;
  if (contributions.error) throw contributions.error;

  const targets: PlanTarget[] = [
    ...assets.data.map((asset) => ({
      key: `asset:${asset.id}`,
      kind: "asset" as const,
      id: asset.id,
      label: asset.kind === "managed" ? asset.name : `${asset.symbol} · ${asset.name}`,
      managed: asset.kind === "managed",
    })),
    ...goals.data.map((goal) => ({ key: `goal:${goal.id}`, kind: "goal" as const, id: goal.id, label: goal.name, managed: false })),
  ];

  if (!plan.data) return { plan: null, rows: [], totalBp: 0, targets };

  const { data: allocations, error } = await supabase
    .from("investment_plan_allocations")
    .select(ALLOCATION_COLUMNS)
    .eq("plan_id", plan.data.id)
    .order("percent_bp", { ascending: false });
  if (error) throw error;

  const actual = planActuals(
    monthISO,
    trades.data.map((trade) => ({
      assetId: trade.asset_id,
      type: trade.type,
      date: trade.date,
      amountEurCents: trade.amount_eur_cents,
      feeEurCents: trade.fee_eur_cents,
      opening: trade.note === OPENING_NOTE,
    })),
    contributions.data.map((contribution) => ({
      savingsGoalId: contribution.savings_goal_id,
      date: contribution.date,
      amountCents: contribution.amount_cents,
    })),
  );

  // An allocation whose asset is archived stays in the plan (it still has a share) but can't be acted on.
  const known = allocations.map((allocation) => {
    const key = allocation.asset_id ? `asset:${allocation.asset_id}` : `goal:${allocation.savings_goal_id}`;
    return { allocation, key, target: targets.find((target) => target.key === key) };
  });
  const planned = splitByBasisPoints(
    plan.data.monthly_cents,
    known.map(({ allocation }) => allocation.percent_bp),
  );

  return {
    plan: {
      monthlyCents: plan.data.monthly_cents,
      horizonYears: plan.data.horizon_years,
      defaultReturnBp: plan.data.expected_return_bp,
    },
    rows: known.map(({ allocation, key, target }, index) => ({
      target: target ?? {
        key,
        kind: allocation.asset_id ? "asset" : "goal",
        id: allocation.asset_id ?? allocation.savings_goal_id!,
        label: "Archivované",
        managed: false,
      },
      percentBp: allocation.percent_bp,
      expectedReturnBp: allocation.expected_return_bp,
      status: planItemStatus(planned[index], actual.get(key) ?? 0),
    })),
    totalBp: allocationTotalBp(allocations.map((allocation) => ({ percentBp: allocation.percent_bp }))),
    targets,
  };
}
