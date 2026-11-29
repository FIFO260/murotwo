import "server-only";

import { nextMonthISO } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database";

export type Transaction = Tables<"transactions">;

export type TransactionFilters = {
  accountId?: string;
  categoryId?: string;
};

/** RLS already scopes this to the current user — no manual user_id filter. */
export async function getTransactionsForMonth(
  monthISO: string,
  filters: TransactionFilters = {},
): Promise<Transaction[]> {
  const supabase = await createClient();

  let query = supabase
    .from("transactions")
    .select("*")
    .gte("date", monthISO)
    .lt("date", nextMonthISO(monthISO))
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });

  if (filters.accountId) query = query.eq("account_id", filters.accountId);
  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);

  const { data, error } = await query;
  if (error) throw error;
  return data;
}

/** All of the user's transactions, unfiltered — used for lifetime balance/net-worth calculations. */
export async function getAllTransactions(): Promise<Transaction[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("transactions").select("*");
  if (error) throw error;
  return data;
}

/** Most recent transactions overall (not month-scoped), for the dashboard's "last 5" list. */
export async function getRecentTransactions(limit: number): Promise<Transaction[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .select("*")
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data;
}
