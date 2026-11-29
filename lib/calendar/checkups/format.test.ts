import { describe, expect, it } from "vitest";

import { formatInterval, formatOverviewHint, formatStatusDetail } from "@/lib/calendar/checkups/format";
import type { CheckupState } from "@/lib/calendar/checkups/status";

const state = (status: CheckupState["status"], nextDueISO: string | null = "2027-05-01"): CheckupState => ({
  status,
  nextDueISO,
  daysUntilDue: 0,
});

describe("formatInterval", () => {
  it("uses Slovak count forms for months and whole years", () => {
    expect([1, 3, 6, 18].map(formatInterval)).toEqual([
      "každý mesiac",
      "každé 3 mesiace",
      "každých 6 mesiacov",
      "každých 18 mesiacov",
    ]);
    expect([12, 24, 60].map(formatInterval)).toEqual(["každý rok", "každé 2 roky", "každých 5 rokov"]);
  });
});

describe("formatStatusDetail", () => {
  it("says when, per status", () => {
    expect(formatStatusDetail({ state: state("ok"), nextAppointment: null })).toBe("Ďalšia: máj 2027");
    expect(formatStatusDetail({ state: state("soon", "2026-12-20"), nextAppointment: null })).toBe("Ďalšia 20. 12. 2026");
    expect(formatStatusDetail({ state: state("overdue", "2026-11-01"), nextAppointment: null })).toBe("Mala byť 1. 11. 2026");
    expect(
      formatStatusDetail({
        state: state("booked"),
        nextAppointment: { eventId: "e", dateISO: "2027-01-12", startAt: null },
      }),
    ).toBe("Termín 12. 1. 2027");
  });
});

describe("formatOverviewHint", () => {
  it("is silent when nothing needs booking", () => {
    expect(formatOverviewHint([{ name: "Zubár", state: state("ok") }, { name: "Očný", state: state("booked") }])).toBeNull();
  });

  it("names a single check-up", () => {
    expect(formatOverviewHint([{ name: "Zubár", state: state("soon") }])).toBe("Zubár — treba sa objednať");
    expect(formatOverviewHint([{ name: "Očný", state: state("overdue") }])).toBe("Očný — prehliadka po termíne");
  });

  it("counts several", () => {
    const due = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, state: state("soon") }));
    expect(formatOverviewHint(due(2))).toBe("2 prehliadky treba objednať");
    expect(formatOverviewHint(due(5))).toBe("5 prehliadok treba objednať");
  });
});
