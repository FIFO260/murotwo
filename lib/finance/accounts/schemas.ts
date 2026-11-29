import { z } from "zod";

export const accountTypeSchema = z.enum(["checking", "savings", "cash", "investment", "credit_card"]);
export type AccountType = z.infer<typeof accountTypeSchema>;

export const createAccountSchema = z.object({
  name: z.string().min(1, { error: "Zadaj názov účtu." }),
  type: accountTypeSchema,
  bank: z.string().optional(),
  ibanLast4: z.string().max(4, { error: "Zadaj najviac 4 znaky." }).optional(),
  currency: z.string().length(3, { error: "Mena má 3 znaky, napr. EUR." }).default("EUR"),
  openingBalanceCents: z.number({ error: "Zadaj platnú sumu." }).int(),
});
export type CreateAccountInput = z.infer<typeof createAccountSchema>;

export const updateAccountSchema = createAccountSchema.extend({
  id: z.uuid(),
});
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;

export const archiveAccountSchema = z.object({ id: z.uuid() });
export type ArchiveAccountInput = z.infer<typeof archiveAccountSchema>;

export const deleteAccountSchema = z.object({ id: z.uuid() });
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
