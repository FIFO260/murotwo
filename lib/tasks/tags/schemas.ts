import { z } from "zod";

export const createTagSchema = z.object({
  name: z.string().min(1, { error: "Zadaj názov štítku." }),
  color: z.string().min(1, { error: "Vyber farbu." }),
});
export type CreateTagInput = z.infer<typeof createTagSchema>;

export const tagIdSchema = z.object({ id: z.uuid() });
export type TagIdInput = z.infer<typeof tagIdSchema>;
