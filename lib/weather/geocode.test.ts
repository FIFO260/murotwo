import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { mapGeocodingResponse } from "@/lib/weather/geocode";

// Trimmed from a real answer for "Zilina" (28. 11. 2026).
const ZILINA = {
  results: [
    {
      id: 3056508,
      name: "Žilina",
      latitude: 49.22315,
      longitude: 18.73941,
      country_code: "SK",
      country: "Slovensko",
      admin1: "Žilinský",
    },
    {
      id: 3061455,
      name: "Žilina",
      latitude: 50.09987,
      longitude: 14.00575,
      country: "Česko",
      admin1: "Stredočeský kraj",
    },
    { id: 1, name: "Bez krajiny", latitude: 1, longitude: 2 },
    { id: 2, name: "Zlé súradnice", latitude: "49", longitude: 18 },
  ],
  generationtime_ms: 0.16,
};

describe("mapGeocodingResponse", () => {
  it("maps name, region and coordinates; skips malformed entries", () => {
    expect(mapGeocodingResponse(ZILINA)).toEqual([
      { name: "Žilina", region: "Žilinský · Slovensko", lat: 49.22315, lon: 18.73941 },
      { name: "Žilina", region: "Stredočeský kraj · Česko", lat: 50.09987, lon: 14.00575 },
      { name: "Bez krajiny", region: "", lat: 1, lon: 2 },
    ]);
  });

  it("returns nothing when there are no results", () => {
    expect(mapGeocodingResponse({ generationtime_ms: 0.08 })).toEqual([]);
    expect(mapGeocodingResponse(null)).toEqual([]);
  });
});
