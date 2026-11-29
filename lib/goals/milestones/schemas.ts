import { z } from "zod";

const optionalText = () => z.string().optional().transform((value) => (value === "" ? undefined : value));

export const createMilestoneSchema = z.object({
  goalId: z.uuid(),
  title: z.string().min(1, { error: "Zadaj názov míľnika." }),
  dueDate: optionalText(),
});
export type CreateMilestoneInput = z.infer<typeof createMilestoneSchema>;

export const updateMilestoneSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1, { error: "Zadaj názov míľnika." }).optional(),
  dueDate: optionalText(),
});
export type UpdateMilestoneInput = z.infer<typeof updateMilestoneSchema>;

export const milestoneIdSchema = z.object({ id: z.uuid() });
export type MilestoneIdInput = z.infer<typeof milestoneIdSchema>;
