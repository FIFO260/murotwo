"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getWeatherSettings } from "@/lib/weather/settings";

const locationIdSchema = z.string().trim().min(1).max(40);

export async function setActiveWeatherLocation(locationId: string): Promise<{ error: string | null }> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Nie si prihlásený." };
  }

  // Only one of the user's own saved locations — never an arbitrary string.
  const parsed = locationIdSchema.safeParse(locationId);
  const { locations } = await getWeatherSettings();
  if (!parsed.success || !locations.some((location) => location.id === parsed.data)) {
    return { error: "Neznáma lokalita." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: user.id, active_weather_location: parsed.data }, { onConflict: "user_id" });

  if (error) {
    return { error: "Lokalitu sa nepodarilo uložiť." };
  }

  revalidatePath("/");
  revalidatePath("/nastavenia");
  return { error: null };
}
