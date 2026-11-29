import { addMonths } from "date-fns";

import { daysBetweenISO, parseIsoDateLocal, toLocalISODate } from "@/lib/dates";

/**
 * Where a preventive check-up stands (F8). Pure: everything comes in as plain
 * "YYYY-MM-DD" dates in Europe/Bratislava, so the same answer on the server,
 * in tests and on any device.
 *
 * - `booked`  — an appointment is planned (today or later); wins over the rest
 * - `overdue` — the next due date has passed
 * - `soon`    — due within the check-up's own `remindDaysBefore` days ("treba sa objednať")
 * - `ok`      — not yet
 * - `unknown` — no visit recorded and nothing booked
 */
export type CheckupStatus = "overdue" | "soon" | "booked" | "ok" | "unknown";

export type CheckupTiming = {
  intervalMonths: number;
  remindDaysBefore: number;
  lastVisitISO: string | null;
  /** Local start date of the nearest appointment that hasn't been logged as a visit and isn't in the past. */
  nextAppointmentISO: string | null;
};

export type CheckupState = {
  status: CheckupStatus;
  /** Last visit + interval; null without a visit. */
  nextDueISO: string | null;
  /** Days from today to `nextDueISO` (negative when overdue); null without a visit. */
  daysUntilDue: number | null;
};

/** Calendar months; a day that doesn't exist in the target month clamps to its last day (31. 1. + 1 → 28./29. 2.). */
export function addMonthsISO(dateISO: string, months: number): string {
  return toLocalISODate(addMonths(parseIsoDateLocal(dateISO), months));
}

export function checkupState(timing: CheckupTiming, todayISO: string): CheckupState {
  const nextDueISO = timing.lastVisitISO ? addMonthsISO(timing.lastVisitISO, timing.intervalMonths) : null;
  const daysUntilDue = nextDueISO ? daysBetweenISO(todayISO, nextDueISO) : null;
  const status: CheckupStatus =
    timing.nextAppointmentISO !== null && timing.nextAppointmentISO >= todayISO
      ? "booked"
      : daysUntilDue === null
        ? "unknown"
        : daysUntilDue < 0
          ? "overdue"
          : daysUntilDue <= timing.remindDaysBefore
            ? "soon"
            : "ok";
  return { status, nextDueISO, daysUntilDue };
}

const URGENCY: Record<CheckupStatus, number> = { overdue: 0, soon: 1, booked: 2, ok: 3, unknown: 4 };

/** Most urgent first; within a status the earliest due date, then name (Slovak collation). */
export function compareCheckups(
  a: { name: string; state: CheckupState },
  b: { name: string; state: CheckupState },
): number {
  return (
    URGENCY[a.state.status] - URGENCY[b.state.status] ||
    (a.state.nextDueISO ?? "9999").localeCompare(b.state.nextDueISO ?? "9999") ||
    a.name.localeCompare(b.name, "sk")
  );
}
