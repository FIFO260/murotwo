import { z } from "zod";

export const createProjectSchema = z.object({
  name: z.string().min(1, { error: "Zadaj názov projektu." }),
  color: z.string().min(1, { error: "Vyber farbu." }),
  icon: z.string().min(1, { error: "Vyber ikonu." }),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = createProjectSchema.extend({
  id: z.uuid(),
});
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const projectIdSchema = z.object({ id: z.uuid() });
export type ProjectIdInput = z.infer<typeof projectIdSchema>;
