import { z } from "zod";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "" → null for the optional text fields (the DB refuses empty strings). */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullable()
    // Nullable too: the form's resolver hands the already-parsed value (null) to the action, which parses again.
    .transform((value) => (value === "" || value === null ? null : value));

/**
 * What the check-up form edits (F8). Privacy rule: only the type, doctor/place
 * and dates — there is deliberately no free-text note field.
 */
export const checkupFormSchema = z.object({
  name: z.string().trim().min(1, "Zadaj názov prehliadky.").max(60, "Názov môže mať najviac 60 znakov."),
  doctor: optionalText(80, "Lekár môže mať najviac 80 znakov."),
  place: optionalText(80, "Miesto môže mať najviac 80 znakov."),
  intervalMonths: z
    .number({ error: "Zadaj interval v mesiacoch." })
    .int("Interval musí byť celé číslo.")
    .min(1, "Interval musí byť aspoň 1 mesiac.")
    .max(120, "Interval môže byť najviac 120 mesiacov."),
  remindDaysBefore: z
    .number({ error: "Zadaj počet dní." })
    .int("Počet dní musí byť celé číslo.")
    .min(0, "Počet dní nemôže byť záporný.")
    .max(365, "Najviac 365 dní."),
});

export type CheckupFormInput = z.input<typeof checkupFormSchema>;
export type CheckupFormValues = z.output<typeof checkupFormSchema>;

export const createCheckupSchema = checkupFormSchema.extend({
  /** Optional last visit when the check-up is created ("" = none). Not in the future — checked against today. */
  lastVisitISO: z.union([z.literal(""), z.string().regex(ISO_DATE, "Zadaj dátum.")]),
});
export type CreateCheckupInput = z.input<typeof createCheckupSchema>;

export const updateCheckupSchema = z.object({ id: z.uuid(), values: checkupFormSchema });
export type UpdateCheckupInput = z.input<typeof updateCheckupSchema>;

export const idSchema = z.object({ id: z.uuid() });
export type IdInput = z.input<typeof idSchema>;

/** "Bol som" from the list: any date up to today. */
export const logVisitSchema = z.object({
  checkupId: z.uuid(),
  visitedOnISO: z.string().regex(ISO_DATE, "Zadaj dátum."),
});
export type LogVisitInput = z.input<typeof logVisitSchema>;

/** "Bol som" on an appointment: the visit date is the appointment's own date. */
export const logVisitFromEventSchema = z.object({ eventId: z.uuid() });
export type LogVisitFromEventInput = z.input<typeof logVisitFromEventSchema>;

/** Plain-date "not in the future" check, shared by the actions. */
export function isNotAfter(dateISO: string, todayISO: string): boolean {
  return dateISO <= todayISO;
}
