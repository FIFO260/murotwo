"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import {
  createTransactionSchema,
  createTransferSchema,
  deleteTransactionSchema,
  deleteTransferSchema,
  updateTransactionSchema,
  type CreateTransactionInput,
  type CreateTransferInput,
  type DeleteTransactionInput,
  type DeleteTransferInput,
  type UpdateTransactionInput,
} from "@/lib/finance/transactions/schemas";

type ActionResult = { error: string | null };
/** Quick entry's "Späť" deletes exactly the row it just created. */
type CreateResult = ActionResult & { id?: string };

function revalidateTransactionPaths() {
  revalidatePath("/financie/transakcie");
  revalidatePath("/financie/rozpocty");
  revalidatePath("/financie");
  revalidatePath("/");
}

export async function createTransaction(input: CreateTransactionInput): Promise<CreateResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createTransactionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .insert({
      user_id: user.id,
      account_id: parsed.data.accountId,
      date: parsed.data.date,
      amount_cents: parsed.data.amountCents,
      description: parsed.data.description ?? null,
      counterparty: parsed.data.counterparty ?? null,
      category_id: parsed.data.categoryId ?? null,
      note: parsed.data.note ?? null,
      source: "manual",
    })
    .select("id")
    .single();

  if (error) return { error: "Transakciu sa nepodarilo vytvoriť." };

  revalidateTransactionPaths();
  return { error: null, id: data.id };
}

/**
 * The `.is("transfer_group_id", null)` guard means a transfer leg matches
 * zero rows instead of updating one — cheaper than a separate read-then-check
 * round trip, since RLS already guarantees `id` belongs to the current user.
 */
export async function updateTransaction(input: UpdateTransactionInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateTransactionSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .update({
      account_id: parsed.data.accountId,
      date: parsed.data.date,
      amount_cents: parsed.data.amountCents,
      description: parsed.data.description ?? null,
      counterparty: parsed.data.counterparty ?? null,
      category_id: parsed.data.categoryId ?? null,
      note: parsed.data.note ?? null,
    })
    .eq("id", parsed.data.id)
    .is("transfer_group_id", null)
    .select("id");

  if (error) return { error: "Transakciu sa nepodarilo upraviť." };
  if (!data || data.length === 0) return { error: "Prevod sa needituje — zmaž a vytvor nový." };

  revalidateTransactionPaths();
  return { error: null };
}

export async function deleteTransaction(input: DeleteTransactionInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = deleteTransactionSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("transactions").delete().eq("id", parsed.data.id);

  if (error) return { error: "Transakciu sa nepodarilo zmazať." };

  revalidateTransactionPaths();
  return { error: null };
}

/**
 * Both legs (opposite sign, no category, shared transfer_group_id) go in
 * one insert — a single SQL INSERT with two VALUES rows, which Postgres
 * already commits atomically. No RPC function needed for that.
 */
export async function createTransfer(input: CreateTransferInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createTransferSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const transferGroupId = crypto.randomUUID();

  const { error } = await supabase.from("transactions").insert([
    {
      user_id: user.id,
      account_id: parsed.data.fromAccountId,
      date: parsed.data.date,
      amount_cents: -parsed.data.amountCents,
      description: parsed.data.description ?? null,
      category_id: null,
      source: "manual",
      transfer_group_id: transferGroupId,
    },
    {
      user_id: user.id,
      account_id: parsed.data.toAccountId,
      date: parsed.data.date,
      amount_cents: parsed.data.amountCents,
      description: parsed.data.description ?? null,
      category_id: null,
      source: "manual",
      transfer_group_id: transferGroupId,
    },
  ]);

  if (error) return { error: "Prevod sa nepodarilo vytvoriť." };

  revalidateTransactionPaths();
  return { error: null };
}

/** Deleting both legs is one grouped DELETE — also atomic, no RPC needed. */
export async function deleteTransfer(input: DeleteTransferInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = deleteTransferSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("transfer_group_id", parsed.data.transferGroupId);

  if (error) return { error: "Prevod sa nepodarilo zmazať." };

  revalidateTransactionPaths();
  return { error: null };
}
