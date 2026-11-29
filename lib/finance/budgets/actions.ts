"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import {
  deleteBudgetSchema,
  upsertBudgetSchema,
  type DeleteBudgetInput,
  type UpsertBudgetInput,
} from "@/lib/finance/budgets/schemas";

type ActionResult = { error: string | null };

function revalidateBudgetPaths() {
  revalidatePath("/financie/rozpocty");
  revalidatePath("/financie");
  revalidatePath("/");
}

export async function upsertBudget(input: UpsertBudgetInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = upsertBudgetSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("budgets").upsert(
    {
      user_id: user.id,
      category_id: parsed.data.categoryId,
      month: parsed.data.month,
      amount_cents: parsed.data.amountCents,
      rollover: parsed.data.rollover,
    },
    { onConflict: "user_id,category_id,month" },
  );

  if (error) return { error: "Rozpočet sa nepodarilo uložiť." };

  revalidateBudgetPaths();
  return { error: null };
}

export async function deleteBudget(input: DeleteBudgetInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = deleteBudgetSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("budgets").delete().eq("id", parsed.data.id);

  if (error) return { error: "Rozpočet sa nepodarilo zmazať." };

  revalidateBudgetPaths();
  return { error: null };
}
