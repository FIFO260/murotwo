import { describe, expect, it } from "vitest";

import { buildCheckupViews, type AppointmentRow, type CheckupRow } from "@/lib/calendar/checkups/build";

const zubar: CheckupRow = { id: "c1", name: "Zubár", doctor: "MUDr. X", place: null, interval_months: 6, remind_days_before: 30 };
const ocny: CheckupRow = { id: "c2", name: "Očný", doctor: null, place: null, interval_months: 24, remind_days_before: 30 };
// 29. 11. 2026, 10:00 in Bratislava (UTC+1)
const now = new Date("2026-11-29T09:00:00Z");
const today = "2026-11-29";
const timed = (id: string, checkupId: string, startAt: string): AppointmentRow => ({
  id,
  checkup_id: checkupId,
  all_day: false,
  start_at: startAt,
  start_date: null,
});

describe("buildCheckupViews", () => {
  it("takes the newest visit as the last one and sorts visits newest first", () => {
    const [view] = buildCheckupViews(
      {
        checkups: [zubar],
        visits: [
          { id: "v1", checkup_id: "c1", visited_on: "2025-11-01", event_id: null },
          { id: "v2", checkup_id: "c1", visited_on: "2026-11-01", event_id: null },
        ],
        appointments: [],
      },
      now,
      today,
    );
    expect(view.lastVisitISO).toBe("2026-11-01");
    expect(view.visits.map((visit) => visit.id)).toEqual(["v2", "v1"]);
    expect(view.state).toMatchObject({ status: "ok", nextDueISO: "2027-05-01" });
  });

  it("books on the nearest future appointment and keeps other check-ups' rows apart", () => {
    const views = buildCheckupViews(
      {
        checkups: [zubar, ocny],
        visits: [{ id: "v1", checkup_id: "c1", visited_on: "2026-01-01", event_id: null }],
        appointments: [
          timed("e2", "c1", "2027-02-01T08:00:00Z"),
          timed("e1", "c1", "2026-12-10T08:00:00Z"),
          { id: "e3", checkup_id: "c2", all_day: true, start_at: null, start_date: "2027-01-05" },
        ],
      },
      now,
      today,
    );
    const z = views.find((view) => view.id === "c1")!;
    expect(z.nextAppointment).toEqual({ eventId: "e1", dateISO: "2026-12-10", startAt: "2026-12-10T08:00:00Z" });
    expect(z.state.status).toBe("booked");
    expect(views.find((view) => view.id === "c2")!.nextAppointment?.eventId).toBe("e3");
  });

  it("offers 'Bol som' only once the appointment has started, and not for logged ones", () => {
    const rows = (startAt: string, visits = [] as { id: string; checkup_id: string; visited_on: string; event_id: string | null }[]) =>
      buildCheckupViews({ checkups: [zubar], visits, appointments: [timed("e1", "c1", startAt)] }, now, today)[0];

    // today 11:00 local — later today: booked, not yet confirmable
    expect(rows("2026-11-29T10:00:00Z")).toMatchObject({ unconfirmedAppointment: null, state: { status: "booked" } });
    // today 9:00 local — started: still booked today, and confirmable
    expect(rows("2026-11-29T08:00:00Z").unconfirmedAppointment?.eventId).toBe("e1");
    expect(rows("2026-11-29T08:00:00Z").state.status).toBe("booked");
    // yesterday, never confirmed: no longer booked, still confirmable
    const past = rows("2026-11-28T08:00:00Z");
    expect(past.nextAppointment).toBeNull();
    expect(past.unconfirmedAppointment?.eventId).toBe("e1");
    // logged: neither
    const logged = rows("2026-11-28T08:00:00Z", [{ id: "v1", checkup_id: "c1", visited_on: "2026-11-28", event_id: "e1" }]);
    expect(logged).toMatchObject({ nextAppointment: null, unconfirmedAppointment: null, lastVisitISO: "2026-11-28" });
  });

  it("uses the Bratislava date of a timed appointment (late evening UTC is the next day)", () => {
    const [view] = buildCheckupViews(
      { checkups: [zubar], visits: [], appointments: [timed("e1", "c1", "2026-12-09T23:30:00Z")] },
      now,
      today,
    );
    expect(view.nextAppointment?.dateISO).toBe("2026-12-10");
  });

  it("orders the most urgent check-up first", () => {
    const views = buildCheckupViews(
      {
        checkups: [ocny, zubar],
        visits: [
          { id: "v1", checkup_id: "c1", visited_on: "2026-01-01", event_id: null },
          { id: "v2", checkup_id: "c2", visited_on: "2026-01-01", event_id: null },
        ],
        appointments: [],
      },
      now,
      today,
    );
    expect(views.map((view) => [view.name, view.state.status])).toEqual([
      ["Zubár", "overdue"],
      ["Očný", "ok"],
    ]);
  });
});
