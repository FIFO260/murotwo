"use server";

import { revalidatePath } from "next/cache";

import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { nextOccurrenceAfter, occurrencesBetween } from "@/lib/rrule";
import {
  createRecurringPaymentSchema,
  recurringPaymentIdSchema,
  updateRecurringPaymentSchema,
  type CreateRecurringPaymentInput,
  type RecurringPaymentIdInput,
  type UpdateRecurringPaymentInput,
} from "@/lib/finance/recurring/schemas";

type ActionResult = { error: string | null };

function revalidateRecurringPaths() {
  revalidatePath("/financie/platby");
  revalidatePath("/financie");
  revalidatePath("/");
}

export async function createRecurringPayment(input: CreateRecurringPaymentInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createRecurringPaymentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("recurring_payments").insert({
    user_id: user.id,
    name: parsed.data.name,
    amount_cents: parsed.data.amountCents,
    account_id: parsed.data.accountId,
    category_id: parsed.data.categoryId ?? null,
    rrule: parsed.data.rrule,
    next_due: parsed.data.nextDue,
    mode: parsed.data.mode,
  });

  if (error) return { error: "Opakovanú platbu sa nepodarilo vytvoriť." };

  revalidateRecurringPaths();
  return { error: null };
}

export async function updateRecurringPayment(input: UpdateRecurringPaymentInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateRecurringPaymentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("recurring_payments")
    .update({
      name: parsed.data.name,
      amount_cents: parsed.data.amountCents,
      account_id: parsed.data.accountId,
      category_id: parsed.data.categoryId ?? null,
      rrule: parsed.data.rrule,
      next_due: parsed.data.nextDue,
      mode: parsed.data.mode,
    })
    .eq("id", parsed.data.id);

  if (error) return { error: "Opakovanú platbu sa nepodarilo upraviť." };

  revalidateRecurringPaths();
  return { error: null };
}

export async function deleteRecurringPayment(input: RecurringPaymentIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = recurringPaymentIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("recurring_payments").delete().eq("id", parsed.data.id);

  if (error) return { error: "Opakovanú platbu sa nepodarilo zmazať." };

  revalidateRecurringPaths();
  return { error: null };
}

export async function toggleRecurringPaymentActive(input: RecurringPaymentIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = recurringPaymentIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { data: existing, error: fetchError } = await supabase
    .from("recurring_payments")
    .select("active")
    .eq("id", parsed.data.id)
    .single();

  if (fetchError || !existing) return { error: "Opakovaná platba sa nenašla." };

  const { error } = await supabase
    .from("recurring_payments")
    .update({ active: !existing.active })
    .eq("id", parsed.data.id);

  if (error) return { error: "Stav sa nepodarilo zmeniť." };

  revalidateRecurringPaths();
  return { error: null };
}

/**
 * `mode:'auto'` only — catches up every active auto payment whose next_due
 * has passed, inserting one transaction per missed occurrence and
 * advancing next_due past today. Idempotent without an RPC: a 23505 on the
 * (recurring_payment_id, date) unique index means this occurrence was
 * already materialized by an earlier, possibly-interrupted run — treated
 * as already-applied, not an error.
 */
export async function catchUpRecurringPayments(): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const supabase = await createClient();
  const today = toLocalISODate(todayInTimeZone());

  const { data: duePayments, error: fetchError } = await supabase
    .from("recurring_payments")
    .select("*")
    .eq("mode", "auto")
    .eq("active", true)
    .lte("next_due", today);

  if (fetchError) return { error: "Nepodarilo sa overiť opakované platby." };
  if (!duePayments || duePayments.length === 0) return { error: null };

  for (const payment of duePayments) {
    const occurrences = occurrencesBetween(payment.rrule, payment.next_due, today);

    for (const occurrenceDate of occurrences) {
      const { error: insertError } = await supabase.from("transactions").insert({
        user_id: user.id,
        account_id: payment.account_id,
        date: occurrenceDate,
        amount_cents: -payment.amount_cents,
        description: payment.name,
        category_id: payment.category_id,
        source: "recurring",
        recurring_payment_id: payment.id,
      });

      if (insertError && insertError.code !== "23505") {
        return { error: "Automatickú platbu sa nepodarilo vytvoriť." };
      }
    }

    const newNextDue = nextOccurrenceAfter(payment.rrule, today);
    if (newNextDue) {
      await supabase.from("recurring_payments").update({ next_due: newNextDue }).eq("id", payment.id);
    }
  }

  revalidateRecurringPaths();
  return { error: null };
}

/**
 * `mode:'remind'` only ("Zaplatené") — creates the transaction for the
 * current next_due occurrence and advances next_due by one occurrence.
 * Never touches more than one occurrence at a time: a reminder that's
 * overdue by several periods is resolved one click at a time, on purpose
 * — remind mode exists so the owner decides, not so the app guesses what
 * happened over several missed months.
 */
export async function markRecurringPaymentPaid(input: RecurringPaymentIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = recurringPaymentIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { data: payment, error: fetchError } = await supabase
    .from("recurring_payments")
    .select("*")
    .eq("id", parsed.data.id)
    .eq("mode", "remind")
    .single();

  if (fetchError || !payment) return { error: "Pripomienka sa nenašla." };

  const { error: insertError } = await supabase.from("transactions").insert({
    user_id: user.id,
    account_id: payment.account_id,
    date: payment.next_due,
    amount_cents: -payment.amount_cents,
    description: payment.name,
    category_id: payment.category_id,
    source: "recurring",
    recurring_payment_id: payment.id,
  });

  if (insertError && insertError.code !== "23505") {
    return { error: "Transakciu sa nepodarilo vytvoriť." };
  }

  const newNextDue = nextOccurrenceAfter(payment.rrule, payment.next_due) ?? payment.next_due;
  const { error: updateError } = await supabase
    .from("recurring_payments")
    .update({ next_due: newNextDue })
    .eq("id", payment.id);

  if (updateError) return { error: "Dátum splatnosti sa nepodarilo posunúť." };

  revalidateRecurringPaths();
  return { error: null };
}

/** `mode:'remind'` only ("Preskočiť") — advances next_due with no transaction. */
export async function skipRecurringPayment(input: RecurringPaymentIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = recurringPaymentIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { data: payment, error: fetchError } = await supabase
    .from("recurring_payments")
    .select("rrule, next_due")
    .eq("id", parsed.data.id)
    .eq("mode", "remind")
    .single();

  if (fetchError || !payment) return { error: "Pripomienka sa nenašla." };

  const newNextDue = nextOccurrenceAfter(payment.rrule, payment.next_due);
  if (!newNextDue) return { error: "Opakovanie už neplatí." };

  const { error: updateError } = await supabase
    .from("recurring_payments")
    .update({ next_due: newNextDue })
    .eq("id", parsed.data.id);

  if (updateError) return { error: "Dátum splatnosti sa nepodarilo posunúť." };

  revalidateRecurringPaths();
  return { error: null };
}
