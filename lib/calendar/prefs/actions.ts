"use server";

import { getCurrentUser } from "@/lib/auth/dal";
import { parseCalendarPrefs, setCalendarPrefsSchema, type SetCalendarPrefsInput } from "@/lib/calendar/prefs/schema";
import { revalidateCalendarPaths } from "@/lib/calendar/revalidate";
import { createClient } from "@/lib/supabase/server";

/** Merges the given layer switches into `user_settings.calendar_prefs`. */
export async function setCalendarPrefs(input: SetCalendarPrefsInput): Promise<{ error: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = setCalendarPrefsSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné nastavenie vrstiev." };

  const supabase = await createClient();
  const { data } = await supabase.from("user_settings").select("calendar_prefs").eq("user_id", user.id).maybeSingle();
  const next = { ...parseCalendarPrefs(data?.calendar_prefs), ...parsed.data };

  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: user.id, calendar_prefs: next }, { onConflict: "user_id" });
  if (error) return { error: "Nastavenie vrstiev sa nepodarilo uložiť." };

  revalidateCalendarPaths();
  return { error: null };
}
