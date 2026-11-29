import { z } from "zod";

import type { WeatherLocation } from "@/types/overview";

export const MAX_WEATHER_LOCATIONS = 5;

export const DEFAULT_WEATHER_LOCATIONS: WeatherLocation[] = [
  { id: "bratislava", name: "Bratislava", lat: 48.1486, lon: 17.1077 },
  { id: "kosice", name: "Košice", lat: 48.7164, lon: 21.2611 },
];

const storedLocationSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(60),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

export type WeatherSettings = { locations: WeatherLocation[]; activeId: string };

/**
 * `user_settings.weather_locations` is jsonb: keep only well-formed entries
 * (at most 5, unique ids), fall back to the defaults when nothing usable is
 * left, and point `activeId` at an existing location.
 */
export function parseWeatherSettings(locationsValue: unknown, activeValue: unknown): WeatherSettings {
  const seen = new Set<string>();
  const locations = (Array.isArray(locationsValue) ? locationsValue : [])
    .flatMap((entry) => {
      const parsed = storedLocationSchema.safeParse(entry);
      if (!parsed.success || seen.has(parsed.data.id)) return [];
      seen.add(parsed.data.id);
      return [parsed.data];
    })
    .slice(0, MAX_WEATHER_LOCATIONS);
  const usable = locations.length > 0 ? locations : DEFAULT_WEATHER_LOCATIONS;
  const activeId =
    typeof activeValue === "string" && usable.some((location) => location.id === activeValue)
      ? activeValue
      : usable[0].id;
  return { locations: usable, activeId };
}

type Result = { settings: WeatherSettings; error: null } | { settings: null; error: string };

export function addWeatherLocation(
  current: WeatherSettings,
  place: Omit<WeatherLocation, "id">,
  newId: string,
): Result {
  if (current.locations.length >= MAX_WEATHER_LOCATIONS) {
    return { settings: null, error: "Máš 5 lokalít — najprv jednu zmaž." };
  }
  return {
    settings: { locations: [...current.locations, { id: newId, ...place }], activeId: current.activeId },
    error: null,
  };
}

export function renameWeatherLocation(current: WeatherSettings, id: string, name: string): Result {
  if (!current.locations.some((location) => location.id === id)) {
    return { settings: null, error: "Neznáma lokalita." };
  }
  return {
    settings: {
      locations: current.locations.map((location) => (location.id === id ? { ...location, name } : location)),
      activeId: current.activeId,
    },
    error: null,
  };
}

/** The last location can't go; removing the one on Prehľad moves Prehľad to the first that's left. */
export function removeWeatherLocation(current: WeatherSettings, id: string): Result {
  if (!current.locations.some((location) => location.id === id)) {
    return { settings: null, error: "Neznáma lokalita." };
  }
  if (current.locations.length <= 1) {
    return { settings: null, error: "Poslednú lokalitu zmazať nejde." };
  }
  const locations = current.locations.filter((location) => location.id !== id);
  return {
    settings: { locations, activeId: current.activeId === id ? locations[0].id : current.activeId },
    error: null,
  };
}
