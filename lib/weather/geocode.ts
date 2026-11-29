import "server-only";

import { cacheLife } from "next/cache";

export type GeocodedPlace = {
  name: string;
  /** "Žilinský · Slovensko" — tells apart the three Žilinas. */
  region: string;
  lat: number;
  lon: number;
};

type GeocodingResponse = {
  results?: {
    name?: unknown;
    latitude?: unknown;
    longitude?: unknown;
    admin1?: unknown;
    country?: unknown;
  }[];
};

/** Pure mapping of Open-Meteo's geocoding answer; no results means no `results` key at all. */
export function mapGeocodingResponse(body: unknown): GeocodedPlace[] {
  const results = (body as GeocodingResponse | null)?.results;
  if (!Array.isArray(results)) return [];
  return results.flatMap((result) => {
    const { name, latitude, longitude, admin1, country } = result;
    if (typeof name !== "string" || typeof latitude !== "number" || typeof longitude !== "number") return [];
    const region = [admin1, country].filter((part): part is string => typeof part === "string").join(" · ");
    return [{ name: name.slice(0, 60), region, lat: latitude, lon: longitude }];
  });
}

/**
 * Fixed host, only the typed name goes out (plan F7 §3). Cached for days —
 * places don't move — so typing the same name twice costs one request.
 */
export async function searchPlaces(query: string): Promise<GeocodedPlace[]> {
  "use cache";
  cacheLife("days");

  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", query);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", "sk");
  url.searchParams.set("format", "json");

  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Open-Meteo geocoding failed: ${response.status}`);
  return mapGeocodingResponse(await response.json());
}
