import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database";

export type Account = Tables<"accounts">;

/** RLS already scopes this to the current user — no manual user_id filter. */
export async function getAccounts(): Promise<Account[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounts")
    .select("*")
    .order("archived", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw error;
  return data;
}

export async function getActiveAccounts(): Promise<Account[]> {
  const accounts = await getAccounts();
  return accounts.filter((account) => !account.archived);
}
