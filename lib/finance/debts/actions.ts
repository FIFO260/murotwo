"use server";

import type { SupabaseClient } from "@supabase/supabase-js";

import { getCurrentUser } from "@/lib/auth/dal";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import {
  debtTransactionSign,
  nextDebtStatus,
  remainingCents,
  settledAtISO,
  type DebtDirection,
} from "@/lib/finance/calc/debts";
import { ensureSystemCategoryId } from "@/lib/finance/categories/system";
import { revalidateDebtPaths } from "@/lib/finance/debts/revalidate";
import {
  addDebtPaymentSchema,
  contactIdSchema,
  createDebtSchema,
  debtIdSchema,
  debtPaymentIdSchema,
  updateDebtSchema,
  type AddDebtPaymentInput,
  type ContactIdInput,
  type CreateDebtInput,
  type DebtIdInput,
  type DebtPaymentIdInput,
  type UpdateDebtInput,
} from "@/lib/finance/debts/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/database";

type ActionResult = { error: string | null };
type Client = SupabaseClient<Database>;

/** The contact with this exact name, created if new. `created` lets a failed debt insert clean it up. */
async function findOrCreateContact(supabase: Client, userId: string, name: string) {
  const find = () => supabase.from("contacts").select("id").eq("name", name).maybeSingle();
  const existing = await find();
  if (existing.data) return { id: existing.data.id, created: false };

  const { data, error } = await supabase.from("contacts").insert({ user_id: userId, name }).select("id").single();
  if (data) return { id: data.id, created: true };
  if (error?.code === "23505") {
    const winner = await find();
    if (winner.data) return { id: winner.data.id, created: false };
  }
  return null;
}

/** A debt transaction: category "Dlhy" of the right kind, so it stays out of budgets and the monthly summary. */
async function insertDebtTransaction(
  supabase: Client,
  userId: string,
  row: { accountId: string; date: string; amountCents: number; counterparty: string; description: string },
): Promise<string | null> {
  const kind = row.amountCents > 0 ? "income" : "expense";
  const categoryId = await ensureSystemCategoryId(supabase, userId, "debts", kind);
  if (!categoryId) return null;
  const { data, error } = await supabase
    .from("transactions")
    .insert({
      user_id: userId,
      account_id: row.accountId,
      date: row.date,
      amount_cents: row.amountCents,
      counterparty: row.counterparty.slice(0, 100),
      description: row.description.slice(0, 140),
      category_id: categoryId,
      source: "manual",
    })
    .select("id")
    .single();
  return error || !data ? null : data.id;
}

/** open ↔ settled follows the repayments (and the amount after an edit); forgiven stays. */
async function syncDebtStatus(supabase: Client, debtId: string) {
  const [debt, payments] = await Promise.all([
    supabase.from("debts").select("amount_cents, status, settled_at").eq("id", debtId).single(),
    supabase.from("debt_payments").select("amount_cents, date").eq("debt_id", debtId),
  ]);
  if (debt.error || payments.error) return;
  const status = debt.data.status as "open" | "settled" | "forgiven";
  const paid = payments.data.reduce((sum, payment) => sum + payment.amount_cents, 0);
  const next = nextDebtStatus({ amountCents: debt.data.amount_cents, status }, paid);
  if (next === status) return;
  await supabase.from("debts").update({ status: next, settled_at: settledAtISO(next, payments.data) }).eq("id", debtId);
}

function debtLabel(description: string | undefined | null) {
  return description?.trim() || "Dlh";
}

export async function createDebt(input: CreateDebtInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createDebtSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };
  const { direction, contactName, amountCents, description, date, dueDate, transactionAccountId } = parsed.data;

  const supabase = await createClient();
  const contact = await findOrCreateContact(supabase, user.id, contactName);
  if (!contact) return { error: "Osobu sa nepodarilo uložiť." };

  let transactionId: string | null = null;
  if (transactionAccountId) {
    transactionId = await insertDebtTransaction(supabase, user.id, {
      accountId: transactionAccountId,
      date,
      amountCents: debtTransactionSign(direction, "create") * amountCents,
      counterparty: contactName,
      description: debtLabel(description),
    });
    if (!transactionId) {
      if (contact.created) await supabase.from("contacts").delete().eq("id", contact.id);
      return { error: "Transakciu sa nepodarilo zapísať." };
    }
  }

  const { error } = await supabase.from("debts").insert({
    user_id: user.id,
    contact_id: contact.id,
    direction,
    amount_cents: amountCents,
    description: description || null,
    date,
    due_date: dueDate ?? null,
    transaction_id: transactionId,
  });
  if (error) {
    if (transactionId) await supabase.from("transactions").delete().eq("id", transactionId);
    if (contact.created) await supabase.from("contacts").delete().eq("id", contact.id);
    return { error: "Dlh sa nepodarilo zapísať." };
  }

  revalidateDebtPaths();
  return { error: null };
}

/** Edits the debt; a linked transaction follows the new amount, direction and date. */
export async function updateDebt(input: UpdateDebtInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateDebtSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };
  const { id, direction, contactName, amountCents, description, date, dueDate } = parsed.data;

  const supabase = await createClient();
  const { data: debt, error: readError } = await supabase
    .from("debts")
    .select("id, transaction_id")
    .eq("id", id)
    .single();
  if (readError || !debt) return { error: "Dlh sa nenašiel." };

  const contact = await findOrCreateContact(supabase, user.id, contactName);
  if (!contact) return { error: "Osobu sa nepodarilo uložiť." };

  const { error } = await supabase
    .from("debts")
    .update({
      contact_id: contact.id,
      direction,
      amount_cents: amountCents,
      description: description || null,
      date,
      due_date: dueDate ?? null,
    })
    .eq("id", id);
  if (error) return { error: "Dlh sa nepodarilo upraviť." };

  if (debt.transaction_id) {
    const signed = debtTransactionSign(direction, "create") * amountCents;
    const categoryId = await ensureSystemCategoryId(supabase, user.id, "debts", signed > 0 ? "income" : "expense");
    const { error: transactionError } = await supabase
      .from("transactions")
      .update({
        date,
        amount_cents: signed,
        counterparty: contactName.slice(0, 100),
        description: debtLabel(description).slice(0, 140),
        ...(categoryId ? { category_id: categoryId } : {}),
      })
      .eq("id", debt.transaction_id);
    if (transactionError) return { error: "Dlh je upravený, ale transakcia nie — uprav ju v transakciách." };
  }

  await syncDebtStatus(supabase, id);
  revalidateDebtPaths();
  return { error: null };
}

/** Forgives what's left: the debt closes as "odpustené" today; repayments so far stay. */
export async function forgiveDebt(input: DebtIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = debtIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("debts")
    .update({ status: "forgiven", settled_at: toLocalISODate(todayInTimeZone()) })
    .eq("id", parsed.data.id)
    .eq("status", "open");
  if (error) return { error: "Dlh sa nepodarilo odpustiť." };

  revalidateDebtPaths();
  return { error: null };
}

/** Repayments go with the debt (cascade); transactions it recorded stay — that money really moved. */
export async function deleteDebt(input: DebtIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = debtIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("debts").delete().eq("id", parsed.data.id);
  if (error) return { error: "Dlh sa nepodarilo zmazať." };

  revalidateDebtPaths();
  return { error: null };
}

/**
 * A (partial) repayment, never more than what's left. With
 * `transactionAccountId` the transaction goes in first and the payment links
 * it; if the payment then fails, the transaction is removed again.
 */
export async function addDebtPayment(input: AddDebtPaymentInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = addDebtPaymentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };
  const { debtId, amountCents, date, note, transactionAccountId } = parsed.data;

  const supabase = await createClient();
  const [debt, payments] = await Promise.all([
    supabase
      .from("debts")
      .select("id, direction, amount_cents, status, description, contacts(name)")
      .eq("id", debtId)
      .single(),
    supabase.from("debt_payments").select("amount_cents").eq("debt_id", debtId),
  ]);
  if (debt.error || !debt.data || payments.error) return { error: "Dlh sa nenašiel." };

  const direction = debt.data.direction as DebtDirection;
  const rest = remainingCents({
    amountCents: debt.data.amount_cents,
    status: debt.data.status as "open" | "settled" | "forgiven",
    payments: payments.data.map((payment) => ({ amountCents: payment.amount_cents })),
  });
  if (rest === 0) return { error: "Tento dlh je už vyrovnaný." };
  if (amountCents > rest) return { error: "Splátka je vyššia než zvyšok dlhu." };

  let transactionId: string | null = null;
  if (transactionAccountId) {
    transactionId = await insertDebtTransaction(supabase, user.id, {
      accountId: transactionAccountId,
      date,
      amountCents: debtTransactionSign(direction, "payment") * amountCents,
      counterparty: debt.data.contacts?.name ?? "",
      description: `Splátka: ${debtLabel(debt.data.description)}`,
    });
    if (!transactionId) return { error: "Transakciu sa nepodarilo zapísať." };
  }

  const { error } = await supabase.from("debt_payments").insert({
    user_id: user.id,
    debt_id: debtId,
    amount_cents: amountCents,
    date,
    note: note || null,
    transaction_id: transactionId,
  });
  if (error) {
    if (transactionId) await supabase.from("transactions").delete().eq("id", transactionId);
    return { error: "Splátku sa nepodarilo zapísať." };
  }

  await syncDebtStatus(supabase, debtId);
  revalidateDebtPaths();
  return { error: null };
}

/** Removes the repayment and, if it recorded one, its transaction (the owner, 24. 11. 2026). */
export async function deleteDebtPayment(input: DebtPaymentIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = debtPaymentIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { data: payment, error: readError } = await supabase
    .from("debt_payments")
    .select("id, debt_id, transaction_id")
    .eq("id", parsed.data.id)
    .single();
  if (readError || !payment) return { error: "Splátka sa nenašla." };

  const { error } = await supabase.from("debt_payments").delete().eq("id", payment.id);
  if (error) return { error: "Splátku sa nepodarilo zmazať." };

  if (payment.transaction_id) {
    const { error: transactionError } = await supabase.from("transactions").delete().eq("id", payment.transaction_id);
    if (transactionError) return { error: "Splátka je zmazaná, ale transakcia nie — zmaž ju v transakciách." };
  }

  await syncDebtStatus(supabase, payment.debt_id);
  revalidateDebtPaths();
  return { error: null };
}

/** Only a person with no debts at all (the owner, 24. 11. 2026) — the database refuses otherwise (restrict). */
export async function deleteContact(input: ContactIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = contactIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("contacts").delete().eq("id", parsed.data.id);
  if (error) {
    if (error.code === "23503") return { error: "Táto osoba má ešte dlhy — zmaž najprv tie." };
    return { error: "Osobu sa nepodarilo zmazať." };
  }

  revalidateDebtPaths();
  return { error: null };
}
