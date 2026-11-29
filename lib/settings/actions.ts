"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { VIDEO_ON_MOBILE_COOKIE } from "@/lib/background/playback";
import {
  backgroundIdSchema,
  backgroundScrimSchema,
  displayNameSchema,
  locationIdSchema,
  placeQuerySchema,
  renameBackgroundSchema,
  renameWeatherLocationSchema,
  weatherPlaceSchema,
  type BackgroundScrimInput,
  type RenameBackgroundInput,
  type RenameWeatherLocationInput,
  type WeatherPlaceInput,
} from "@/lib/settings/schemas";
import {
  addWeatherLocation as addLocation,
  removeWeatherLocation as removeLocation,
  renameWeatherLocation as renameLocation,
  type WeatherSettings,
} from "@/lib/settings/weather-locations";
import { createClient } from "@/lib/supabase/server";
import { searchPlaces, type GeocodedPlace } from "@/lib/weather/geocode";
import { getWeatherSettings } from "@/lib/weather/settings";

type ActionResult = { error: string | null };

const NOT_SIGNED_IN = "Nie si prihlásený.";

function revalidateSettings() {
  revalidatePath("/nastavenia");
  revalidatePath("/");
}

/** Upserts the given user_settings columns for the signed-in user. */
async function saveSettings(
  userId: string,
  values: {
    display_name?: string | null;
    keyboard_shortcuts?: boolean;
    video_on_mobile?: boolean;
    background_id?: string | null;
  },
  failure: string,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("user_settings")
    .upsert({ user_id: userId, ...values }, { onConflict: "user_id" });
  if (error) return { error: error.code === "23503" ? "Toto pozadie už neexistuje." : failure };
  // Shell reads these on every page, so the whole app layout re-renders.
  revalidatePath("/", "layout");
  return { error: null };
}

export async function setDisplayName(name: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = displayNameSchema.safeParse(name);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné meno." };
  return saveSettings(user.id, { display_name: parsed.data }, "Meno sa nepodarilo uložiť.");
}

export async function setKeyboardShortcuts(enabled: boolean): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = z.boolean().safeParse(enabled);
  if (!parsed.success) return { error: "Neplatná hodnota." };
  return saveSettings(user.id, { keyboard_shortcuts: parsed.data }, "Skratky sa nepodarilo uložiť.");
}

export async function setVideoOnMobile(enabled: boolean): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = z.boolean().safeParse(enabled);
  if (!parsed.success) return { error: "Neplatná hodnota." };
  const failure = "Nastavenie videa sa nepodarilo uložiť.";
  const result = await saveSettings(user.id, { video_on_mobile: parsed.data }, failure);
  if (result.error) return result;
  // Mirror for the built-in video, which also plays on the login page (no session there to read the row).
  const cookieStore = await cookies();
  cookieStore.set(VIDEO_ON_MOBILE_COOKIE, parsed.data ? "1" : "0", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  return result;
}

/** null = the built-in video. The composite FK refuses anyone else's background. */
export async function setBackground(backgroundId: string | null): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = backgroundIdSchema.safeParse(backgroundId);
  if (!parsed.success) return { error: "Neznáme pozadie." };
  return saveSettings(user.id, { background_id: parsed.data }, "Pozadie sa nepodarilo uložiť.");
}

export async function setBackgroundScrim(input: BackgroundScrimInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = backgroundScrimSchema.safeParse(input);
  if (!parsed.success) return { error: "Stmavenie musí byť od 20 do 80 %." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("backgrounds")
    .update({ scrim_pct: parsed.data.scrimPct })
    .eq("id", parsed.data.id)
    .select("id");
  if (error?.message.includes("backgrounds_scrim_floor_check")) {
    return { error: "Pri tomto pozadí to menej nejde — sklo by bolo príliš svetlé na čítanie." };
  }
  if (error || !data?.length) return { error: "Stmavenie sa nepodarilo uložiť." };
  revalidatePath("/", "layout");
  return { error: null };
}

export async function renameBackground(input: RenameBackgroundInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = renameBackgroundSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatný názov." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("backgrounds")
    .update({ name: parsed.data.name })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || !data?.length) return { error: "Názov sa nepodarilo uložiť." };
  revalidatePath("/nastavenia");
  return { error: null };
}

// Počasie ---------------------------------------------------------------------------------------------------

async function saveWeather(userId: string, settings: WeatherSettings): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("user_settings")
    .upsert(
      { user_id: userId, weather_locations: settings.locations, active_weather_location: settings.activeId },
      { onConflict: "user_id" },
    );
  if (error) return { error: "Lokality sa nepodarilo uložiť." };
  revalidateSettings();
  return { error: null };
}

export async function addWeatherLocation(input: WeatherPlaceInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = weatherPlaceSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatná lokalita." };

  const result = addLocation(await getWeatherSettings(), parsed.data, crypto.randomUUID());
  if (result.error !== null) return { error: result.error };
  return saveWeather(user.id, result.settings);
}

export async function renameWeatherLocation(input: RenameWeatherLocationInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = renameWeatherLocationSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatný názov." };

  const result = renameLocation(await getWeatherSettings(), parsed.data.id, parsed.data.name);
  if (result.error !== null) return { error: result.error };
  return saveWeather(user.id, result.settings);
}

export async function removeWeatherLocation(locationId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = locationIdSchema.safeParse(locationId);
  if (!parsed.success) return { error: "Neznáma lokalita." };

  const result = removeLocation(await getWeatherSettings(), parsed.data);
  if (result.error !== null) return { error: result.error };
  return saveWeather(user.id, result.settings);
}

/** Open-Meteo geocoding from the server — the browser never talks to a third party (CSP connect-src 'self'). */
export async function searchWeatherPlaces(query: string): Promise<{ error: string | null; places: GeocodedPlace[] }> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN, places: [] };
  const parsed = placeQuerySchema.safeParse(query);
  if (!parsed.success) return { error: null, places: [] };

  try {
    return { error: null, places: await searchPlaces(parsed.data) };
  } catch {
    return { error: "Hľadanie teraz nefunguje. Skús to znova alebo zadaj súradnice.", places: [] };
  }
}
