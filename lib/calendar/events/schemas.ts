import { RRule } from "rrule";
import { z } from "zod";

import { EVENT_COLOR_KEYS } from "@/lib/calendar/colors";
import { isNonexistentLocalTime, parseTimeHHmm, wallTimeToInstant } from "@/lib/calendar/time";
import { addDaysISO } from "@/lib/dates";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidRrule(value: string): boolean {
  try {
    RRule.fromString(value);
    return !/DTSTART/i.test(value);
  } catch {
    return false;
  }
}

/**
 * What the event form edits. All-day end is *inclusive* here ("do 21. 11.")
 * because that's how people read a date range; `toEventRow` converts it to
 * the DB's exclusive end. Times are Europe/Bratislava wall-clock.
 */
export const eventFormSchema = z
  .object({
    title: z.string().trim().min(1, "Zadaj názov.").max(200, "Názov je príliš dlhý."),
    allDay: z.boolean(),
    startDate: z.string().regex(ISO_DATE, "Zadaj dátum."),
    startTime: z.string(),
    endDate: z.string().regex(ISO_DATE, "Zadaj dátum."),
    endTime: z.string(),
    location: z.string().trim().max(200),
    note: z.string().trim().max(2000),
    color: z.enum(EVENT_COLOR_KEYS).nullable(),
    tag: z.string().trim().max(40, "Štítok môže mať najviac 40 znakov."),
    rrule: z.string().refine((value) => value === "" || isValidRrule(value), "Neplatné opakovanie."),
    /** F8: the appointment belongs to this check-up (layer "Zdravie"). */
    checkupId: z.uuid().nullable(),
  })
  .superRefine((values, ctx) => {
    // A check-up appointment is always one-off — the check-up's interval does the repeating (F8 decision 3).
    if (values.checkupId && values.rrule !== "") {
      ctx.addIssue({ code: "custom", path: ["rrule"], message: "Termín prehliadky sa neopakuje." });
    }
    if (values.allDay) {
      if (values.endDate < values.startDate) {
        ctx.addIssue({ code: "custom", path: ["endDate"], message: "Koniec nemôže byť pred začiatkom." });
      }
      return;
    }
    if (!HH_MM.test(values.startTime)) {
      ctx.addIssue({ code: "custom", path: ["startTime"], message: "Zadaj čas." });
      return;
    }
    if (!HH_MM.test(values.endTime)) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "Zadaj čas." });
      return;
    }
    const start = `${values.startDate}T${values.startTime}`;
    const end = `${values.endDate}T${values.endTime}`;
    if (end <= start) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: "Koniec musí byť po začiatku." });
    }
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;

/** The DB-shaped columns of an event (without id/user/timestamps/exdates). */
export type EventRowInput = {
  title: string;
  all_day: boolean;
  start_at: string | null;
  end_at: string | null;
  start_date: string | null;
  end_date: string | null;
  location: string | null;
  note: string | null;
  color: string | null;
  tag: string | null;
  rrule: string | null;
  checkup_id: string | null;
};

/** Validated form values → DB row: wall-clock → instants, inclusive → exclusive all-day end, "" → null. */
export function toEventRow(values: EventFormValues): EventRowInput {
  const common = {
    title: values.title,
    location: values.location || null,
    // Privacy rule (F8): a check-up appointment keeps no note — no health details anywhere.
    note: values.checkupId ? null : values.note || null,
    color: values.color,
    tag: values.tag || null,
    rrule: values.rrule || null,
    checkup_id: values.checkupId,
  };
  if (values.allDay) {
    return {
      ...common,
      all_day: true,
      start_at: null,
      end_at: null,
      start_date: values.startDate,
      end_date: addDaysISO(values.endDate, 1),
    };
  }
  return {
    ...common,
    all_day: false,
    start_at: wallTimeToInstant(values.startDate, values.startTime),
    end_at: wallTimeToInstant(values.endDate, values.endTime),
    start_date: null,
    end_date: null,
  };
}

/** Non-blocking hint for the form: a start/end time skipped by the spring DST change. */
export function nonexistentTimeWarning(values: Pick<EventFormValues, "allDay" | "startDate" | "startTime" | "endDate" | "endTime">): string | null {
  if (values.allDay) return null;
  const skipped = [
    HH_MM.test(values.startTime) && isNonexistentLocalTime(values.startDate, parseTimeHHmm(values.startTime)),
    HH_MM.test(values.endTime) && isNonexistentLocalTime(values.endDate, parseTimeHHmm(values.endTime)),
  ].some(Boolean);
  return skipped ? "V tento deň sa posúva čas o hodinu dopredu — čas medzi 2:00 a 3:00 neexistuje, uloží sa o hodinu neskôr." : null;
}

export const eventIdSchema = z.object({ id: z.uuid() });
export type EventIdInput = z.infer<typeof eventIdSchema>;

export const updateEventSchema = z.object({ id: z.uuid(), values: eventFormSchema });
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const deleteOccurrenceSchema = z.object({
  id: z.uuid(),
  occurrenceDateISO: z.string().regex(ISO_DATE),
});
export type DeleteOccurrenceInput = z.infer<typeof deleteOccurrenceSchema>;
