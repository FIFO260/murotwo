import { z } from "zod";

export const habitFrequencyTypeSchema = z.enum(["daily", "times_per_week", "specific_weekdays"]);
export type HabitFrequencyType = z.infer<typeof habitFrequencyTypeSchema>;

/**
 * An untouched <input/> submits "", not undefined — normalized here so the
 * action's `?? null` treats it the same as a field that was never touched.
 * Same helper as lib/tasks/schemas.ts.
 */
const optionalText = () => z.string().optional().transform((value) => (value === "" ? undefined : value));

const habitFieldsSchema = z.object({
  name: z.string().min(1, { error: "Zadaj názov návyku." }),
  icon: z.string().min(1),
  color: z.string().min(1),
  frequencyType: habitFrequencyTypeSchema,
  timesPerWeek: z.coerce.number().int().min(1).max(7).optional(),
  weekdays: z.array(z.coerce.number().int().min(1).max(7)).optional(),
  targetCount: z.coerce.number().int().min(1).optional(),
  targetUnit: optionalText(),
  goalId: z.uuid().optional(),
});

/** Mirrors the habits table's frequency check constraint (F4 plan §2) — rejected here with a clear
 * message instead of letting Postgres' check constraint surface a generic DB error. */
function refineHabitFrequency(data: z.infer<typeof habitFieldsSchema>, ctx: z.RefinementCtx) {
  if (data.frequencyType === "times_per_week" && data.timesPerWeek === undefined) {
    ctx.addIssue({ code: "custom", message: "Zadaj, koľkokrát týždenne.", path: ["timesPerWeek"] });
  }
  if (data.frequencyType !== "times_per_week" && data.timesPerWeek !== undefined) {
    ctx.addIssue({ code: "custom", message: "Neplatná kombinácia frekvencie.", path: ["timesPerWeek"] });
  }
  if (data.frequencyType === "specific_weekdays" && (!data.weekdays || data.weekdays.length === 0)) {
    ctx.addIssue({ code: "custom", message: "Vyber aspoň jeden deň.", path: ["weekdays"] });
  }
  if (data.frequencyType !== "specific_weekdays" && data.weekdays && data.weekdays.length > 0) {
    ctx.addIssue({ code: "custom", message: "Neplatná kombinácia frekvencie.", path: ["weekdays"] });
  }
  if (data.targetUnit !== undefined && data.targetCount === undefined) {
    ctx.addIssue({ code: "custom", message: "Jednotka vyžaduje nastavený cieľ.", path: ["targetUnit"] });
  }
}

export const createHabitSchema = habitFieldsSchema.superRefine(refineHabitFrequency);
export type CreateHabitInput = z.infer<typeof createHabitSchema>;

export const updateHabitSchema = habitFieldsSchema.extend({ id: z.uuid() }).superRefine(refineHabitFrequency);
export type UpdateHabitInput = z.infer<typeof updateHabitSchema>;

export const habitIdSchema = z.object({ id: z.uuid() });
export type HabitIdInput = z.infer<typeof habitIdSchema>;

export const setHabitArchivedSchema = z.object({ id: z.uuid(), archived: z.boolean() });
export type SetHabitArchivedInput = z.infer<typeof setHabitArchivedSchema>;

/**
 * The one check-in action — first check-in, odfajknutie, backfill and
 * "+1" counter all go through this (F4 plan §6). `date` defaults to today
 * in the action; `count <= 0` deletes the day's row rather than storing a
 * zero, so "no row" stays the only shape of "not done".
 */
export const setHabitLogSchema = z.object({
  habitId: z.uuid(),
  date: optionalText(),
  count: z.coerce.number().int(),
});
export type SetHabitLogInput = z.infer<typeof setHabitLogSchema>;
