"use server";

import type { SupabaseClient } from "@supabase/supabase-js";

import { getCurrentUser } from "@/lib/auth/dal";
import { nextSavingsGoalStatus, savedCents } from "@/lib/finance/calc/savings";
import { revalidateSavingsPaths } from "@/lib/finance/savings/revalidate";
import {
  addSavingsContributionSchema,
  createSavingsGoalSchema,
  savingsContributionIdSchema,
  savingsGoalIdSchema,
  updateSavingsGoalSchema,
  type AddSavingsContributionInput,
  type CreateSavingsGoalInput,
  type SavingsContributionIdInput,
  type SavingsGoalIdInput,
  type UpdateSavingsGoalInput,
} from "@/lib/finance/savings/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/database";

type ActionResult = { error: string | null };

function goalColumns(input: CreateSavingsGoalInput) {
  return {
    name: input.name,
    target_cents: input.targetCents,
    target_date: input.targetDate ?? null,
    account_id: input.accountId ?? null,
    goal_id: input.goalId ?? null,
    icon: input.icon,
  };
}

/** active ↔ reached follows the total after any change to contributions or the target. */
async function syncGoalStatus(supabase: SupabaseClient<Database>, goalId: string) {
  const [goal, contributions] = await Promise.all([
    supabase.from("savings_goals").select("status, target_cents").eq("id", goalId).single(),
    supabase.from("savings_contributions").select("amount_cents").eq("savings_goal_id", goalId),
  ]);
  if (goal.error || contributions.error) return;
  const saved = savedCents(contributions.data.map((row) => ({ amountCents: row.amount_cents })));
  const status = goal.data.status as "active" | "reached" | "archived";
  const next = nextSavingsGoalStatus(status, saved, goal.data.target_cents);
  if (next !== status) await supabase.from("savings_goals").update({ status: next }).eq("id", goalId);
}

export async function createSavingsGoal(input: CreateSavingsGoalInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createSavingsGoalSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("savings_goals").insert({ user_id: user.id, ...goalColumns(parsed.data) });
  if (error) return { error: "Cieľ sa nepodarilo vytvoriť." };

  revalidateSavingsPaths();
  return { error: null };
}

export async function updateSavingsGoal(input: UpdateSavingsGoalInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateSavingsGoalSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("savings_goals").update(goalColumns(parsed.data)).eq("id", parsed.data.id);
  if (error) return { error: "Cieľ sa nepodarilo upraviť." };

  // A new target can move it in or out of "Dosiahnuté".
  await syncGoalStatus(supabase, parsed.data.id);
  revalidateSavingsPaths();
  return { error: null };
}

export async function archiveSavingsGoal(input: SavingsGoalIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = savingsGoalIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("savings_goals").update({ status: "archived" }).eq("id", parsed.data.id);
  if (error) return { error: "Cieľ sa nepodarilo archivovať." };

  revalidateSavingsPaths();
  return { error: null };
}

/** Contributions go with the goal (cascade); transfers they recorded stay — that money really moved. */
export async function deleteSavingsGoal(input: SavingsGoalIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = savingsGoalIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("savings_goals").delete().eq("id", parsed.data.id);
  if (error) return { error: "Cieľ sa nepodarilo zmazať." };

  revalidateSavingsPaths();
  return { error: null };
}

/**
 * A deposit (amount > 0) or withdrawal (< 0). With `transferAccountId` on a
 * goal that has its own account, both transfer legs go in one insert first
 * (atomic, as createTransfer) and the contribution links the leg on the
 * goal's account; if the contribution then fails, the transfer is removed
 * again so the two never disagree.
 */
export async function addSavingsContribution(input: AddSavingsContributionInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = addSavingsContributionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };
  const { goalId, amountCents, date, note, transferAccountId } = parsed.data;

  const supabase = await createClient();
  const { data: goal, error: goalError } = await supabase
    .from("savings_goals")
    .select("id, name, account_id")
    .eq("id", goalId)
    .single();
  if (goalError || !goal) return { error: "Cieľ sa nenašiel." };

  let transactionId: string | null = null;
  let transferGroupId: string | null = null;

  if (transferAccountId) {
    if (!goal.account_id) return { error: "Tento cieľ nemá vlastný účet — vklad je len vyhradený." };
    if (transferAccountId === goal.account_id) return { error: "Vyber iný účet, než na ktorom cieľ sporí." };

    transferGroupId = crypto.randomUUID();
    const magnitude = Math.abs(amountCents);
    const [fromAccount, toAccount] =
      amountCents > 0 ? [transferAccountId, goal.account_id] : [goal.account_id, transferAccountId];
    const leg = (accountId: string, amount: number) => ({
      user_id: user.id,
      account_id: accountId,
      date,
      amount_cents: amount,
      description: `Sporenie: ${goal.name}`,
      category_id: null,
      source: "manual",
      transfer_group_id: transferGroupId,
    });

    const { data: legs, error: transferError } = await supabase
      .from("transactions")
      .insert([leg(fromAccount, -magnitude), leg(toAccount, magnitude)])
      .select("id, account_id");
    if (transferError || !legs) return { error: "Prevod sa nepodarilo zapísať." };
    transactionId = legs.find((row) => row.account_id === goal.account_id)?.id ?? null;
  }

  const { error } = await supabase.from("savings_contributions").insert({
    user_id: user.id,
    savings_goal_id: goalId,
    amount_cents: amountCents,
    date,
    note: note || null,
    transaction_id: transactionId,
  });
  if (error) {
    if (transferGroupId) await supabase.from("transactions").delete().eq("transfer_group_id", transferGroupId);
    return { error: "Vklad sa nepodarilo zapísať." };
  }

  await syncGoalStatus(supabase, goalId);
  revalidateSavingsPaths();
  return { error: null };
}

/** Removes the contribution and, if it recorded a transfer, both legs of that transfer (the owner, 24. 11. 2026). */
export async function deleteSavingsContribution(input: SavingsContributionIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = savingsContributionIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { data: contribution, error: readError } = await supabase
    .from("savings_contributions")
    .select("id, savings_goal_id, transaction_id")
    .eq("id", parsed.data.id)
    .single();
  if (readError || !contribution) return { error: "Vklad sa nenašiel." };

  let transferGroupId: string | null = null;
  if (contribution.transaction_id) {
    const { data: leg } = await supabase
      .from("transactions")
      .select("transfer_group_id")
      .eq("id", contribution.transaction_id)
      .single();
    transferGroupId = leg?.transfer_group_id ?? null;
  }

  const { error } = await supabase.from("savings_contributions").delete().eq("id", contribution.id);
  if (error) return { error: "Vklad sa nepodarilo zmazať." };

  if (transferGroupId) {
    const { error: transferError } = await supabase.from("transactions").delete().eq("transfer_group_id", transferGroupId);
    if (transferError) return { error: "Vklad je zmazaný, ale prevod nie — zmaž ho v transakciách." };
  }

  await syncGoalStatus(supabase, contribution.savings_goal_id);
  revalidateSavingsPaths();
  return { error: null };
}
