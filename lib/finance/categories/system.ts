import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/types/database";

/**
 * Categories the app creates itself (F6): "Dlhy" for debt transactions and
 * "Investície" for trades, dividends and Portu contributions. Budgets, the
 * monthly summary and the category breakdown leave them out like transfers
 * (excludedCategoryIds). Found by system_key, not by name — the owner may rename
 * them. Created on first use; a parallel create loses the unique race and
 * reads the winner's row.
 */
const SYSTEM_CATEGORIES = {
  debts: { name: "Dlhy", icon: "HandCoins", color: "#c4b5fd" },
  investments: { name: "Investície", icon: "TrendingUp", color: "#a78bfa" },
} as const;

export type SystemCategoryKey = keyof typeof SYSTEM_CATEGORIES;

export async function ensureSystemCategoryId(
  supabase: SupabaseClient<Database>,
  userId: string,
  key: SystemCategoryKey,
  kind: "income" | "expense",
): Promise<string | null> {
  const find = () => supabase.from("categories").select("id").eq("system_key", key).eq("kind", kind).maybeSingle();

  const existing = await find();
  if (existing.data) return existing.data.id;

  const { data, error } = await supabase
    .from("categories")
    .insert({ user_id: userId, kind, sort: 99, system_key: key, ...SYSTEM_CATEGORIES[key] })
    .select("id")
    .single();
  if (data) return data.id;
  if (error?.code === "23505") return (await find()).data?.id ?? null;
  return null;
}
