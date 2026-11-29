import { z } from "zod";

export const taskStatusSchema = z.enum(["todo", "in_progress", "done"]);
export type TaskStatus = z.infer<typeof taskStatusSchema>;

/**
 * Excludes "done" on purpose: completing a task always goes through
 * completeTask's idempotent next-occurrence logic (§6 of the F3 plan), so
 * the edit form's status field — a /impeccable audit P0 fix giving
 * keyboard users a non-drag way to reach "Rozpracované" — only ever
 * offers the two non-terminal states. Only rendered for a task that isn't
 * already done; completing/reopening stays on the checkbox.
 */
export const nonTerminalTaskStatusSchema = z.enum(["todo", "in_progress"]);
export type NonTerminalTaskStatus = z.infer<typeof nonTerminalTaskStatusSchema>;

export const taskPrioritySchema = z.enum(["P1", "P2", "P3", "P4"]);
export type TaskPriority = z.infer<typeof taskPrioritySchema>;

/**
 * An untouched <input type="date"/"time"> or textarea submits "", not
 * undefined — left as plain `.optional()`, "" would reach the DB as an
 * empty string, which Postgres rejects outright for `date`/`time` columns
 * (invalid input syntax). Normalized to undefined here so the action's
 * `?? null` handles it the same as a field that was never touched.
 */
const optionalText = () => z.string().optional().transform((value) => (value === "" ? undefined : value));

export const createTaskSchema = z.object({
  title: z.string().min(1, { error: "Zadaj názov úlohy." }),
  description: optionalText(),
  priority: taskPrioritySchema,
  dueDate: optionalText(),
  dueTime: optionalText(),
  projectId: z.uuid().optional(),
  goalId: z.uuid().optional(),
  rrule: optionalText(),
  tagIds: z.array(z.uuid()).optional(),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = createTaskSchema.omit({ tagIds: true }).extend({
  id: z.uuid(),
  status: nonTerminalTaskStatusSchema.optional(),
});
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const taskIdSchema = z.object({ id: z.uuid() });
export type TaskIdInput = z.infer<typeof taskIdSchema>;

export const updateTaskPositionSchema = z.object({
  id: z.uuid(),
  position: z.string().min(1),
  status: taskStatusSchema.optional(),
  dueDate: z.string().nullable().optional(),
  projectId: z.uuid().nullable().optional(),
});
export type UpdateTaskPositionInput = z.infer<typeof updateTaskPositionSchema>;

export const createSubtaskSchema = z.object({
  parentId: z.uuid(),
  title: z.string().min(1, { error: "Zadaj názov podúlohy." }),
});
export type CreateSubtaskInput = z.infer<typeof createSubtaskSchema>;

export const quickAddTaskSchema = z.object({
  rawText: z.string().min(1, { error: "Zadaj text úlohy." }),
});
export type QuickAddTaskInput = z.infer<typeof quickAddTaskSchema>;

export const attachTagSchema = z.object({ taskId: z.uuid(), tagId: z.uuid() });
export type AttachTagInput = z.infer<typeof attachTagSchema>;
