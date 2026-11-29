import { describe, expect, it } from "vitest";

import { checkupFormSchema, createCheckupSchema, isNotAfter, logVisitSchema } from "@/lib/calendar/checkups/schemas";

const valid = { name: " Zubár ", doctor: "  ", place: "Poliklinika", intervalMonths: 6, remindDaysBefore: 30 };

describe("checkupFormSchema", () => {
  it("trims, and turns empty optional fields into null", () => {
    expect(checkupFormSchema.parse(valid)).toEqual({
      name: "Zubár",
      doctor: null,
      place: "Poliklinika",
      intervalMonths: 6,
      remindDaysBefore: 30,
    });
  });

  it("keeps the same limits as the database", () => {
    const bad = (patch: Partial<typeof valid>) => checkupFormSchema.safeParse({ ...valid, ...patch }).success;
    expect(bad({ name: "" })).toBe(false);
    expect(bad({ name: "x".repeat(61) })).toBe(false);
    expect(bad({ doctor: "x".repeat(81) })).toBe(false);
    expect(bad({ intervalMonths: 0 })).toBe(false);
    expect(bad({ intervalMonths: 121 })).toBe(false);
    expect(bad({ intervalMonths: 1.5 })).toBe(false);
    expect(bad({ remindDaysBefore: -1 })).toBe(false);
    expect(bad({ remindDaysBefore: 366 })).toBe(false);
    expect(bad({ remindDaysBefore: 0, intervalMonths: 120 })).toBe(true);
  });

  it("has no field for health notes", () => {
    expect(Object.keys(checkupFormSchema.shape).sort()).toEqual(
      ["doctor", "intervalMonths", "name", "place", "remindDaysBefore"].sort(),
    );
    expect(checkupFormSchema.parse({ ...valid, note: "diagnóza" })).not.toHaveProperty("note");
  });
});

describe("createCheckupSchema / logVisitSchema", () => {
  it("accepts an empty or ISO last visit only", () => {
    expect(createCheckupSchema.safeParse({ ...valid, lastVisitISO: "" }).success).toBe(true);
    expect(createCheckupSchema.safeParse({ ...valid, lastVisitISO: "2026-05-01" }).success).toBe(true);
    expect(createCheckupSchema.safeParse({ ...valid, lastVisitISO: "1. 5. 2026" }).success).toBe(false);
  });

  it("needs a uuid and an ISO date", () => {
    expect(logVisitSchema.safeParse({ checkupId: "x", visitedOnISO: "2026-05-01" }).success).toBe(false);
    expect(
      logVisitSchema.safeParse({ checkupId: "3f1b8f9e-1c2d-4e5f-8a9b-0c1d2e3f4a5b", visitedOnISO: "2026-05-01" }).success,
    ).toBe(true);
  });

  it("isNotAfter compares plain dates", () => {
    expect(isNotAfter("2026-11-29", "2026-11-29")).toBe(true);
    expect(isNotAfter("2026-11-30", "2026-11-29")).toBe(false);
  });
});
