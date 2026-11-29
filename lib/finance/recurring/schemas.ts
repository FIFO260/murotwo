import { z } from "zod";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Neplatný dátum." });

export const recurringPaymentModeSchema = z.enum(["remind", "auto"]);
export type RecurringPaymentMode = z.infer<typeof recurringPaymentModeSchema>;

export const createRecurringPaymentSchema = z.object({
  name: z.string().min(1, { error: "Zadaj názov platby." }),
  amountCents: z
    .number({ error: "Zadaj platnú sumu." })
    .int()
    .positive({ error: "Suma musí byť kladná." }),
  accountId: z.uuid(),
  categoryId: z.uuid().optional(),
  rrule: z.string().min(1, { error: "Vyber opakovanie." }),
  nextDue: isoDateSchema,
  mode: recurringPaymentModeSchema,
});
export type CreateRecurringPaymentInput = z.infer<typeof createRecurringPaymentSchema>;

export const updateRecurringPaymentSchema = createRecurringPaymentSchema.extend({ id: z.uuid() });
export type UpdateRecurringPaymentInput = z.infer<typeof updateRecurringPaymentSchema>;

/** Shared by every id-only action: delete, toggle-active, mark-paid, skip. */
export const recurringPaymentIdSchema = z.object({ id: z.uuid() });
export type RecurringPaymentIdInput = z.infer<typeof recurringPaymentIdSchema>;
