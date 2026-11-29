import { checkupState, compareCheckups, type CheckupState } from "@/lib/calendar/checkups/status";
import { toLocalISODateFromInstant } from "@/lib/dates";

export type CheckupRow = {
  id: string;
  name: string;
  doctor: string | null;
  place: string | null;
  interval_months: number;
  remind_days_before: number;
};
export type VisitRow = { id: string; checkup_id: string; visited_on: string; event_id: string | null };
export type AppointmentRow = {
  id: string;
  checkup_id: string | null;
  all_day: boolean;
  start_at: string | null;
  start_date: string | null;
};

export type Appointment = { eventId: string; dateISO: string; startAt: string | null };

export type CheckupView = {
  id: string;
  name: string;
  doctor: string | null;
  place: string | null;
  intervalMonths: number;
  remindDaysBefore: number;
  /** Newest first. */
  visits: { id: string; visitedOnISO: string; eventId: string | null }[];
  lastVisitISO: string | null;
  /** Nearest appointment today or later that isn't logged yet. */
  nextAppointment: Appointment | null;
  /** Latest appointment that has started but has no visit — offers "Bol som". */
  unconfirmedAppointment: Appointment | null;
  state: CheckupState;
};

function appointmentOf(row: AppointmentRow): Appointment | null {
  if (row.all_day) return row.start_date ? { eventId: row.id, dateISO: row.start_date, startAt: null } : null;
  return row.start_at ? { eventId: row.id, dateISO: toLocalISODateFromInstant(row.start_at), startAt: row.start_at } : null;
}

function hasStarted(appointment: Appointment, now: Date, todayISO: string): boolean {
  return appointment.startAt ? new Date(appointment.startAt).getTime() <= now.getTime() : appointment.dateISO <= todayISO;
}

/** Raw rows → one view per check-up, most urgent first. Pure, so it's unit-tested without a database. */
export function buildCheckupViews(
  rows: { checkups: CheckupRow[]; visits: VisitRow[]; appointments: AppointmentRow[] },
  now: Date,
  todayISO: string,
): CheckupView[] {
  const loggedEvents = new Set(rows.visits.map((visit) => visit.event_id).filter((id): id is string => id !== null));

  return rows.checkups
    .map((checkup): CheckupView => {
      const visits = rows.visits
        .filter((visit) => visit.checkup_id === checkup.id)
        .map((visit) => ({ id: visit.id, visitedOnISO: visit.visited_on, eventId: visit.event_id }))
        .sort((a, b) => b.visitedOnISO.localeCompare(a.visitedOnISO));
      const open = rows.appointments
        .filter((row) => row.checkup_id === checkup.id && !loggedEvents.has(row.id))
        .map(appointmentOf)
        .filter((appointment): appointment is Appointment => appointment !== null)
        .sort((a, b) => (a.startAt ?? a.dateISO).localeCompare(b.startAt ?? b.dateISO));
      const nextAppointment = open.find((appointment) => appointment.dateISO >= todayISO) ?? null;
      const unconfirmedAppointment = open.filter((appointment) => hasStarted(appointment, now, todayISO)).at(-1) ?? null;
      const lastVisitISO = visits[0]?.visitedOnISO ?? null;

      return {
        id: checkup.id,
        name: checkup.name,
        doctor: checkup.doctor,
        place: checkup.place,
        intervalMonths: checkup.interval_months,
        remindDaysBefore: checkup.remind_days_before,
        visits,
        lastVisitISO,
        nextAppointment,
        unconfirmedAppointment,
        state: checkupState(
          {
            intervalMonths: checkup.interval_months,
            remindDaysBefore: checkup.remind_days_before,
            lastVisitISO,
            nextAppointmentISO: nextAppointment?.dateISO ?? null,
          },
          todayISO,
        ),
      };
    })
    .sort(compareCheckups);
}
