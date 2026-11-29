import { z } from "zod";

export const loginSchema = z.object({
  email: z.email({ error: "Zadaj platný email." }),
  password: z.string().min(1, { error: "Zadaj heslo." }),
});

export type LoginInput = z.infer<typeof loginSchema>;
