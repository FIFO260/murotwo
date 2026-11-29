import { cacheLife } from "next/cache";

import type { WeatherSnapshot } from "@/types/overview";

type OpenMeteoResponse = {
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
    weather_code: number;
  };
};

/**
 * WMO weather codes (https://open-meteo.com/en/docs — "WMO Weather interpretation
 * codes") collapsed to our small condition set. Pure + exported so it's
 * unit-testable without a network call.
 */
export function mapWeatherCode(code: number): WeatherSnapshot["condition"] {
  if (code === 0 || code === 1) return "clear";
  if (code === 2 || code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 67) return "rain";
  if (code >= 71 && code <= 86) return "snow";
  if (code >= 95) return "storm";
  return "cloudy";
}

/**
 * No API key needed (Open-Meteo is free/open for non-commercial use).
 * 'use cache' + cacheLife('hours'), not fetch's own `next.revalidate` —
 * project convention for time-bound external data (see kod/CLAUDE.md).
 */
export async function getWeather(lat: number, lon: number): Promise<WeatherSnapshot> {
  "use cache";
  cacheLife("hours");

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("current", "temperature_2m,relative_humidity_2m,weather_code");

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Open-Meteo request failed: ${res.status}`);
  }

  const data = (await res.json()) as OpenMeteoResponse;

  return {
    temperatureC: Math.round(data.current.temperature_2m),
    humidityPercent: Math.round(data.current.relative_humidity_2m),
    condition: mapWeatherCode(data.current.weather_code),
  };
}
