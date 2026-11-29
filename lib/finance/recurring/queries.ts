import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database";

export type RecurringPayment = Tables<"recurring_payments">;

/** RLS already scopes this to the current user — no manual user_id filter. */
export async function getRecurringPayments(): Promise<RecurringPayment[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recurring_payments")
    .select("*")
    .order("next_due", { ascending: true });

  if (error) throw error;
  return data;
}
