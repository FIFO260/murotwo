import { z } from "zod";

import { GOAL_AREAS } from "@/lib/goals/areas";

export const goalAreaSchema = z.enum(GOAL_AREAS);
export const goalStatusSchema = z.enum(["active", "completed", "archived"]);
export const goalProgressModeSchema = z.enum(["auto", "manual"]);

/** An untouched <input/> submits "", not undefined — same helper as lib/tasks/schemas.ts. */
const optionalText = () => z.string().optional().transform((value) => (value === "" ? undefined : value));

/** Weights BETWEEN categories (milestones/tasks/habits/savings) — see lib/goals/calc/progress.ts. */
export const goalProgressWeightsSchema = z.object({
  milestones: z.coerce.number().min(0).max(100).optional(),
  tasks: z.coerce.number().min(0).max(100).optional(),
  habits: z.coerce.number().min(0).max(100).optional(),
  savings: z.coerce.number().min(0).max(100).optional(),
});

export const createGoalSchema = z.object({
  name: z.string().min(1, { error: "Zadaj názov cieľa." }),
  description: optionalText(),
  area: goalAreaSchema,
  deadline: optionalText(),
  icon: z.string().min(1),
  color: z.string().min(1),
  progressMode: goalProgressModeSchema,
  manualProgressPercent: z.coerce.number().int().min(0).max(100).optional(),
});
export type CreateGoalInput = z.infer<typeof createGoalSchema>;

export const updateGoalSchema = createGoalSchema.extend({ id: z.uuid() });
export type UpdateGoalInput = z.infer<typeof updateGoalSchema>;

export const goalIdSchema = z.object({ id: z.uuid() });
export type GoalIdInput = z.infer<typeof goalIdSchema>;

export const setGoalStatusSchema = z.object({ id: z.uuid(), status: goalStatusSchema });
export type SetGoalStatusInput = z.infer<typeof setGoalStatusSchema>;

/** `weights: null` means "equal split" — same shape as computeGoalProgressPercent's optional weights arg. */
export const setGoalWeightsSchema = z.object({ id: z.uuid(), weights: goalProgressWeightsSchema.nullable() });
export type SetGoalWeightsInput = z.infer<typeof setGoalWeightsSchema>;
