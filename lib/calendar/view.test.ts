import { describe, expect, it } from "vitest";

import { calendarHref, calendarItemHref, isValidISODate, parseCalendarParams } from "@/lib/calendar/view";

const fallback = { view: "tyzden" as const, todayISO: "2026-11-17" };

describe("parseCalendarParams", () => {
  it("reads a valid view and date", () => {
    expect(parseCalendarParams({ pohlad: "mesiac", datum: "2026-12-24" }, fallback)).toEqual({
      view: "mesiac",
      anchorISO: "2026-12-24",
      explicitView: true,
    });
  });

  it("falls back for missing or malformed values", () => {
    expect(parseCalendarParams({}, fallback)).toEqual({ view: "tyzden", anchorISO: "2026-11-17", explicitView: false });
    expect(parseCalendarParams({ pohlad: "rok", datum: "2026-02-30" }, fallback)).toEqual({
      view: "tyzden",
      anchorISO: "2026-11-17",
      explicitView: false,
    });
  });

  it("validates real dates", () => {
    expect(isValidISODate("2028-02-29")).toBe(true);
    expect(isValidISODate("2027-02-29")).toBe(false);
    expect(isValidISODate("17.11.2026")).toBe(false);
  });

  it("builds links", () => {
    expect(calendarHref("den", "2026-11-17")).toBe("/kalendar?pohlad=den&datum=2026-11-17");
    expect(calendarItemHref("own:abc:2026-11-18", "2026-11-18")).toBe(
      "/kalendar?pohlad=den&datum=2026-11-18&udalost=own%3Aabc%3A2026-11-18",
    );
  });
});
