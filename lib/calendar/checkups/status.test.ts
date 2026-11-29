import { describe, expect, it } from "vitest";

import { addMonthsISO, checkupState, compareCheckups, type CheckupTiming } from "@/lib/calendar/checkups/status";

const base: CheckupTiming = { intervalMonths: 6, remindDaysBefore: 30, lastVisitISO: null, nextAppointmentISO: null };

describe("addMonthsISO", () => {
  it("clamps to the last day of a shorter month", () => {
    expect(addMonthsISO("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsISO("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsISO("2026-08-31", 6)).toBe("2027-02-28");
  });

  it("crosses years and leaves ordinary days alone", () => {
    expect(addMonthsISO("2026-11-29", 6)).toBe("2027-05-29");
    expect(addMonthsISO("2026-03-15", 24)).toBe("2028-03-15");
  });
});

describe("checkupState", () => {
  const today = "2026-11-29";

  it("is unknown without a visit or an appointment", () => {
    expect(checkupState(base, today)).toEqual({ status: "unknown", nextDueISO: null, daysUntilDue: null });
  });

  it("is ok when the due date is further than the reminder threshold", () => {
    const state = checkupState({ ...base, lastVisitISO: "2026-11-01" }, today);
    expect(state).toEqual({ status: "ok", nextDueISO: "2027-05-01", daysUntilDue: 153 });
  });

  it("turns soon exactly at the type's own threshold", () => {
    // due 2026-12-29 = 30 days from today
    expect(checkupState({ ...base, lastVisitISO: "2026-06-29" }, today).status).toBe("soon");
    expect(checkupState({ ...base, lastVisitISO: "2026-06-29", remindDaysBefore: 29 }, today).status).toBe("ok");
    expect(checkupState({ ...base, lastVisitISO: "2026-06-30" }, today).status).toBe("ok"); // 31 days
  });

  it("with a 0-day threshold is soon only on the due day", () => {
    const zero = { ...base, remindDaysBefore: 0 };
    expect(checkupState({ ...zero, lastVisitISO: "2026-05-29" }, today)).toMatchObject({ status: "soon", daysUntilDue: 0 });
    expect(checkupState({ ...zero, lastVisitISO: "2026-05-30" }, today).status).toBe("ok");
  });

  it("is overdue the day after the due date", () => {
    expect(checkupState({ ...base, lastVisitISO: "2026-05-28" }, today)).toMatchObject({
      status: "overdue",
      nextDueISO: "2026-11-28",
      daysUntilDue: -1,
    });
  });

  it("is booked whenever an appointment is today or later — even if overdue or never visited", () => {
    expect(checkupState({ ...base, lastVisitISO: "2025-01-01", nextAppointmentISO: "2027-01-12" }, today)).toMatchObject({
      status: "booked",
      nextDueISO: "2025-07-01",
    });
    expect(checkupState({ ...base, nextAppointmentISO: today }, today).status).toBe("booked");
  });

  it("ignores an appointment that is already in the past", () => {
    expect(checkupState({ ...base, lastVisitISO: "2026-05-28", nextAppointmentISO: "2026-11-28" }, today).status).toBe(
      "overdue",
    );
  });
});

describe("compareCheckups", () => {
  const today = "2026-11-29";
  const make = (name: string, timing: Partial<CheckupTiming>) => ({ name, state: checkupState({ ...base, ...timing }, today) });

  it("orders overdue → soon → booked → ok → unknown, then by due date and name", () => {
    const list = [
      make("Neznámy", {}),
      make("Očný", { lastVisitISO: "2026-11-01" }),
      make("Zubár", { lastVisitISO: "2026-05-01" }),
      make("Dermatológ", { lastVisitISO: "2026-06-15" }),
      make("Hygiena", { nextAppointmentISO: "2026-12-10" }),
      make("Alergológ", { lastVisitISO: "2026-04-01" }),
    ];
    expect(list.sort(compareCheckups).map((c) => c.name)).toEqual([
      "Alergológ",
      "Zubár",
      "Dermatológ",
      "Hygiena",
      "Očný",
      "Neznámy",
    ]);
  });
});
