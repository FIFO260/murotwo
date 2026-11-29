import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database";

export type Budget = Tables<"budgets">;

/** RLS already scopes this to the current user — no manual user_id filter. */
export async function getBudgetsForMonth(monthISO: string): Promise<Budget[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("budgets").select("*").eq("month", monthISO);
  if (error) throw error;
  return data;
}
