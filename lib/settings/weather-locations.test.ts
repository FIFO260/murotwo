import { describe, expect, it } from "vitest";

import {
  addWeatherLocation,
  DEFAULT_WEATHER_LOCATIONS,
  parseWeatherSettings,
  removeWeatherLocation,
  renameWeatherLocation,
  type WeatherSettings,
} from "@/lib/settings/weather-locations";

const ba = { id: "ba", name: "Bratislava", lat: 48.1486, lon: 17.1077 };
const za = { id: "za", name: "Žilina", lat: 49.2231, lon: 18.7394 };
const two: WeatherSettings = { locations: [ba, za], activeId: "za" };

describe("parseWeatherSettings", () => {
  it("keeps valid entries and the active id", () => {
    expect(parseWeatherSettings([ba, za], "za")).toEqual(two);
  });

  it("drops malformed and duplicate entries, caps at 5", () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ ...ba, id: `l${i}` }));
    const parsed = parseWeatherSettings([{ id: "x" }, { ...ba, lat: 200 }, ba, { ...ba }, ...many], "ba");
    expect(parsed.locations.map((l) => l.id)).toEqual(["ba", "l0", "l1", "l2", "l3"]);
  });

  it("falls back to the defaults and the first location", () => {
    expect(parseWeatherSettings(null, "ba")).toEqual({
      locations: DEFAULT_WEATHER_LOCATIONS,
      activeId: DEFAULT_WEATHER_LOCATIONS[0].id,
    });
    expect(parseWeatherSettings([ba, za], "gone").activeId).toBe("ba");
  });
});

describe("addWeatherLocation", () => {
  it("appends with the given id and keeps the active one", () => {
    const result = addWeatherLocation(two, { name: "Chata", lat: 49.08, lon: 19.61 }, "new");
    expect(result.settings?.locations.at(-1)).toEqual({ id: "new", name: "Chata", lat: 49.08, lon: 19.61 });
    expect(result.settings?.activeId).toBe("za");
  });

  it("refuses a 6th", () => {
    const five = { locations: Array.from({ length: 5 }, (_, i) => ({ ...ba, id: `l${i}` })), activeId: "l0" };
    expect(addWeatherLocation(five, ba, "x")).toEqual({
      settings: null,
      error: "Máš 5 lokalít — najprv jednu zmaž.",
    });
  });
});

describe("renameWeatherLocation", () => {
  it("renames only that location", () => {
    const renamed = renameWeatherLocation(two, "ba", "Doma").settings;
    expect(renamed?.locations.map((l) => l.name)).toEqual(["Doma", "Žilina"]);
  });

  it("rejects an unknown id", () => {
    expect(renameWeatherLocation(two, "nope", "x").error).toBe("Neznáma lokalita.");
  });
});

describe("removeWeatherLocation", () => {
  it("moves Prehľad to the first remaining location when the active one goes", () => {
    expect(removeWeatherLocation(two, "za").settings).toEqual({ locations: [ba], activeId: "ba" });
  });

  it("keeps the active one when another goes", () => {
    expect(removeWeatherLocation(two, "ba").settings).toEqual({ locations: [za], activeId: "za" });
  });

  it("never removes the last location", () => {
    expect(removeWeatherLocation({ locations: [ba], activeId: "ba" }, "ba").error).toBe(
      "Poslednú lokalitu zmazať nejde.",
    );
  });
});
