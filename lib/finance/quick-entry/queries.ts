import "server-only";

import { connection } from "next/server";

import { addDaysISO, todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { getActiveAccounts } from "@/lib/finance/accounts/queries";
import { getCategories } from "@/lib/finance/categories/queries";
import { buildQuickEntryContext, type QuickEntryContext } from "@/lib/finance/quick-entry/context";
import { SUGGESTION_WINDOW_DAYS, type HistoryEntry } from "@/lib/finance/quick-entry/suggest";
import { createClient } from "@/lib/supabase/server";

// Explicit columns: only what the suggestions use (F6 rule for transactions).
const HISTORY_COLUMNS =
  "date, amount_cents, counterparty, description, category_id, account_id, transfer_group_id, source, created_at";

/**
 * The quick-entry overlay's data, computed once per layout render — the client
 * gets the compact result (buildQuickEntryContext), never the history itself.
 */
export async function getQuickEntryContext(): Promise<QuickEntryContext> {
  await connection();
  const todayISO = toLocalISODate(todayInTimeZone());
  const supabase = await createClient();

  const [accounts, categories, history] = await Promise.all([
    getActiveAccounts(),
    getCategories(),
    supabase
      .from("transactions")
      .select(HISTORY_COLUMNS)
      .gte("date", addDaysISO(todayISO, -SUGGESTION_WINDOW_DAYS))
      .lte("date", todayISO),
  ]);
  if (history.error) throw history.error;

  const entries: HistoryEntry[] = history.data.map((row) => ({
    date: row.date,
    amountCents: row.amount_cents,
    counterparty: row.counterparty,
    description: row.description,
    categoryId: row.category_id,
    accountId: row.account_id,
    transferGroupId: row.transfer_group_id,
    source: row.source,
    createdAt: row.created_at,
  }));

  return buildQuickEntryContext(entries, accounts, categories, todayISO);
}
