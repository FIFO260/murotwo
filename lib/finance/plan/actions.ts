"use server";

import { getCurrentUser } from "@/lib/auth/dal";
import { startOfMonthISO, todayInTimeZone } from "@/lib/dates";
import { DEFAULT_INVESTMENT_RETURN_BP } from "@/lib/finance/calc/plan";
import { revalidatePlanPaths } from "@/lib/finance/plan/revalidate";
import { savePlanSchema, type SavePlanInput } from "@/lib/finance/plan/schemas";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { error: string | null };

const ALLOCATION_COLUMNS = "asset_id, savings_goal_id, percent_bp, expected_return_bp";

/**
 * Creates or overwrites the one active plan. Allocations are replaced
 * (delete + insert, like task_tags); if the insert fails, the previous rows
 * are put back so the plan is never left empty.
 */
export async function savePlan(input: SavePlanInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = savePlanSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };
  const { monthlyCents, horizonYears, allocations } = parsed.data;

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("investment_plans")
    .select("id")
    .eq("active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let planId = existing?.id ?? null;
  if (planId) {
    const { error } = await supabase
      .from("investment_plans")
      .update({ monthly_cents: monthlyCents, horizon_years: horizonYears })
      .eq("id", planId);
    if (error) return { error: "Plán sa nepodarilo uložiť." };
  } else {
    const { data, error } = await supabase
      .from("investment_plans")
      .insert({
        user_id: user.id,
        name: "Plán",
        monthly_cents: monthlyCents,
        expected_return_bp: DEFAULT_INVESTMENT_RETURN_BP,
        horizon_years: horizonYears,
        start_date: startOfMonthISO(todayInTimeZone()),
      })
      .select("id")
      .single();
    if (error || !data) return { error: "Plán sa nepodarilo uložiť." };
    planId = data.id;
  }

  const { data: previous } = await supabase.from("investment_plan_allocations").select(ALLOCATION_COLUMNS).eq("plan_id", planId);
  const { error: deleteError } = await supabase.from("investment_plan_allocations").delete().eq("plan_id", planId);
  if (deleteError) return { error: "Plán sa nepodarilo uložiť." };

  const rows = (list: { asset_id: string | null; savings_goal_id: string | null; percent_bp: number; expected_return_bp: number }[]) =>
    list.map((row) => ({ user_id: user.id, plan_id: planId!, ...row }));
  const { error: insertError } = await supabase.from("investment_plan_allocations").insert(
    rows(
      allocations.map((allocation) => ({
        asset_id: allocation.assetId ?? null,
        savings_goal_id: allocation.savingsGoalId ?? null,
        percent_bp: allocation.percentBp,
        expected_return_bp: allocation.expectedReturnBp,
      })),
    ),
  );
  if (insertError) {
    if (previous?.length) await supabase.from("investment_plan_allocations").insert(rows(previous));
    return { error: "Rozdelenie sa nepodarilo uložiť." };
  }

  revalidatePlanPaths();
  return { error: null };
}
