import { z } from "zod";

import { GOAL_ICON_NAMES } from "@/lib/goals/icons";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Neplatný dátum." });

export const createSavingsGoalSchema = z.object({
  name: z.string().trim().min(1, { error: "Zadaj názov." }).max(80, { error: "Názov je príliš dlhý." }),
  targetCents: z.number({ error: "Zadaj cieľovú sumu." }).int().positive({ error: "Cieľová suma musí byť kladná." }),
  targetDate: isoDateSchema.optional(),
  /** Absent = earmarked on the current account. */
  accountId: z.uuid().optional(),
  goalId: z.uuid().optional(),
  icon: z.enum(GOAL_ICON_NAMES as [string, ...string[]]),
});
export type CreateSavingsGoalInput = z.infer<typeof createSavingsGoalSchema>;

export const updateSavingsGoalSchema = createSavingsGoalSchema.extend({ id: z.uuid() });
export type UpdateSavingsGoalInput = z.infer<typeof updateSavingsGoalSchema>;

export const savingsGoalIdSchema = z.object({ id: z.uuid() });
export type SavingsGoalIdInput = z.infer<typeof savingsGoalIdSchema>;

export const addSavingsContributionSchema = z.object({
  goalId: z.uuid(),
  /** Signed: negative = withdrawal. */
  amountCents: z
    .number({ error: "Zadaj sumu." })
    .int()
    .refine((value) => value !== 0, { error: "Suma nemôže byť nula." }),
  date: isoDateSchema,
  note: z.string().trim().max(200, { error: "Poznámka je príliš dlhá." }).optional(),
  /** The other side of the transfer (from it for a deposit, to it for a withdrawal); absent = no transfer. */
  transferAccountId: z.uuid().optional(),
});
export type AddSavingsContributionInput = z.infer<typeof addSavingsContributionSchema>;

export const savingsContributionIdSchema = z.object({ id: z.uuid() });
export type SavingsContributionIdInput = z.infer<typeof savingsContributionIdSchema>;
