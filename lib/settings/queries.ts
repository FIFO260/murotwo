import "server-only";

import { cache } from "react";

import { getCurrentUser } from "@/lib/auth/dal";
import { getVerifiedTotpFactors } from "@/lib/auth/mfa/queries";
import { getBackgroundThumbnails } from "@/lib/background/queries";
import {
  DEFAULT_WEATHER_LOCATIONS,
  parseWeatherSettings,
  type WeatherSettings,
} from "@/lib/settings/weather-locations";
import { createClient } from "@/lib/supabase/server";

export type CustomBackground = {
  id: string;
  kind: "image" | "video";
  name: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  scrimPct: number;
  /** The floor measured at upload — the slider can't go below it (backgrounds_scrim_floor_check). */
  minScrimPct: number;
  createdAt: string;
  /** Signed ~480 px thumbnail; null if it couldn't be signed. */
  thumbUrl: string | null;
};

export type ShellSettings = {
  /** The greeting's name (Nastavenia → Profil); null = a greeting without a name. */
  displayName: string | null;
  keyboardShortcuts: boolean;
  videoOnMobile: boolean;
  backgroundId: string | null;
};

export const DEFAULT_SHELL_SETTINGS: ShellSettings = {
  displayName: null,
  keyboardShortcuts: true,
  videoOnMobile: true,
  backgroundId: null,
};

/** What every page of the app needs (Shell): one row, defaults when it doesn't exist yet. */
export const getShellSettings = cache(async (): Promise<ShellSettings> => {
  const user = await getCurrentUser();
  if (!user) return DEFAULT_SHELL_SETTINGS;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_settings")
    .select("display_name, keyboard_shortcuts, video_on_mobile, background_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !data) return DEFAULT_SHELL_SETTINGS;

  return {
    displayName: data.display_name,
    keyboardShortcuts: data.keyboard_shortcuts,
    videoOnMobile: data.video_on_mobile,
    backgroundId: data.background_id,
  };
});

export type SettingsPageData = ShellSettings & {
  weather: WeatherSettings;
  backgrounds: CustomBackground[];
  factorCount: number;
  /** The saved custom pair (any device), or null. */
  customColors: [string, string] | null;
};

export async function getSettingsPageData(): Promise<SettingsPageData> {
  const fallbackWeather = { locations: DEFAULT_WEATHER_LOCATIONS, activeId: DEFAULT_WEATHER_LOCATIONS[0].id };
  const user = await getCurrentUser();
  if (!user) {
    return { ...DEFAULT_SHELL_SETTINGS, weather: fallbackWeather, backgrounds: [], factorCount: 0, customColors: null };
  }

  const supabase = await createClient();
  const [settings, backgrounds, factors] = await Promise.all([
    supabase
      .from("user_settings")
      // One literal: supabase-js types the row from the select string and can't follow a concatenation.
      .select(
        // One literal: supabase-js types the row from the select string, a concatenation turns it into an error type.
        "display_name, weather_locations, active_weather_location, keyboard_shortcuts, video_on_mobile, background_id, custom_accent, custom_accent_contrast",
      )
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("backgrounds")
      .select("id, kind, name, size_bytes, width, height, scrim_pct, min_scrim_pct, created_at")
      .order("created_at"),
    getVerifiedTotpFactors(),
  ]);

  const row = settings.data;
  const thumbs = await getBackgroundThumbnails((backgrounds.data ?? []).map((bg) => bg.id));
  return {
    displayName: row?.display_name ?? null,
    keyboardShortcuts: row?.keyboard_shortcuts ?? DEFAULT_SHELL_SETTINGS.keyboardShortcuts,
    videoOnMobile: row?.video_on_mobile ?? DEFAULT_SHELL_SETTINGS.videoOnMobile,
    backgroundId: row?.background_id ?? null,
    weather: row ? parseWeatherSettings(row.weather_locations, row.active_weather_location) : fallbackWeather,
    backgrounds: (backgrounds.data ?? []).map((bg) => ({
      id: bg.id,
      kind: bg.kind === "video" ? "video" : "image",
      name: bg.name,
      sizeBytes: bg.size_bytes,
      width: bg.width,
      height: bg.height,
      scrimPct: bg.scrim_pct,
      minScrimPct: bg.min_scrim_pct,
      createdAt: bg.created_at,
      thumbUrl: thumbs[bg.id] ?? null,
    })),
    factorCount: factors.length,
    customColors:
      row?.custom_accent && row.custom_accent_contrast ? [row.custom_accent, row.custom_accent_contrast] : null,
  };
}
