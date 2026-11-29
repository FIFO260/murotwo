import { describe, expect, it } from "vitest";

import { mapWeatherCode } from "@/lib/weather/open-meteo";

describe("mapWeatherCode", () => {
  it("maps clear-sky codes", () => {
    expect(mapWeatherCode(0)).toBe("clear");
    expect(mapWeatherCode(1)).toBe("clear");
  });

  it("maps cloudy codes", () => {
    expect(mapWeatherCode(2)).toBe("cloudy");
    expect(mapWeatherCode(3)).toBe("cloudy");
  });

  it("maps fog codes", () => {
    expect(mapWeatherCode(45)).toBe("fog");
    expect(mapWeatherCode(48)).toBe("fog");
  });

  it("maps the rain/drizzle/showers range", () => {
    expect(mapWeatherCode(51)).toBe("rain");
    expect(mapWeatherCode(61)).toBe("rain");
    expect(mapWeatherCode(67)).toBe("rain");
  });

  it("maps the snow range", () => {
    expect(mapWeatherCode(71)).toBe("snow");
    expect(mapWeatherCode(86)).toBe("snow");
  });

  it("maps thunderstorm codes to storm", () => {
    expect(mapWeatherCode(95)).toBe("storm");
    expect(mapWeatherCode(99)).toBe("storm");
  });

  it("falls back to cloudy for a code in none of the known ranges", () => {
    expect(mapWeatherCode(20)).toBe("cloudy");
  });
});
