import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database";

export type Category = Tables<"categories">;

/** RLS already scopes this to the current user — no manual user_id filter. */
export async function getCategories(): Promise<Category[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .order("kind", { ascending: true })
    .order("sort", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw error;
  return data;
}
