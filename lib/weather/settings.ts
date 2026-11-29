import "server-only";

import { getCurrentUser } from "@/lib/auth/dal";
import {
  DEFAULT_WEATHER_LOCATIONS,
  parseWeatherSettings,
  type WeatherSettings,
} from "@/lib/settings/weather-locations";
import { createClient } from "@/lib/supabase/server";

/** The saved locations and the one Prehľad shows; defaults rather than an error that would break Prehľad. */
export async function getWeatherSettings(): Promise<WeatherSettings> {
  const fallback = { locations: DEFAULT_WEATHER_LOCATIONS, activeId: DEFAULT_WEATHER_LOCATIONS[0].id };

  const user = await getCurrentUser();
  if (!user) return fallback;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_settings")
    .select("weather_locations, active_weather_location")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) return fallback;
  return parseWeatherSettings(data.weather_locations, data.active_weather_location);
}
