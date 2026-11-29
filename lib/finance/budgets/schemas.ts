import { z } from "zod";

const monthSchema = z.string().regex(/^\d{4}-\d{2}-01$/, { error: "Mesiac musí byť prvý deň mesiaca." });

export const upsertBudgetSchema = z.object({
  categoryId: z.uuid(),
  month: monthSchema,
  amountCents: z
    .number({ error: "Zadaj platnú sumu." })
    .int()
    .positive({ error: "Suma musí byť kladná." }),
  rollover: z.boolean().default(false),
});
export type UpsertBudgetInput = z.infer<typeof upsertBudgetSchema>;

export const deleteBudgetSchema = z.object({ id: z.uuid() });
export type DeleteBudgetInput = z.infer<typeof deleteBudgetSchema>;
