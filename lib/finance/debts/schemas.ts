import { z } from "zod";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Neplatný dátum." });

export const debtSchema = z.object({
  direction: z.enum(["i_owe", "owes_me"]),
  /** An existing person by name, or a new one — the action finds or creates the contact. */
  contactName: z.string().trim().min(1, { error: "Zadaj osobu." }).max(80, { error: "Meno je príliš dlhé." }),
  amountCents: z.number({ error: "Zadaj sumu." }).int().positive({ error: "Suma musí byť kladná." }),
  description: z.string().trim().max(200, { error: "Popis je príliš dlhý." }).optional(),
  date: isoDateSchema,
  dueDate: isoDateSchema.optional(),
});

export const createDebtSchema = debtSchema.extend({
  /** Also record the money moving on this account (category "Dlhy"); absent = just a note. */
  transactionAccountId: z.uuid().optional(),
});
export type CreateDebtInput = z.infer<typeof createDebtSchema>;

/** Editing keeps the linked transaction (if any) and moves its amount and date along. */
export const updateDebtSchema = debtSchema.extend({ id: z.uuid() });
export type UpdateDebtInput = z.infer<typeof updateDebtSchema>;

export const debtIdSchema = z.object({ id: z.uuid() });
export type DebtIdInput = z.infer<typeof debtIdSchema>;

export const addDebtPaymentSchema = z.object({
  debtId: z.uuid(),
  amountCents: z.number({ error: "Zadaj sumu splátky." }).int().positive({ error: "Suma musí byť kladná." }),
  date: isoDateSchema,
  note: z.string().trim().max(200, { error: "Poznámka je príliš dlhá." }).optional(),
  transactionAccountId: z.uuid().optional(),
});
export type AddDebtPaymentInput = z.infer<typeof addDebtPaymentSchema>;

export const debtPaymentIdSchema = z.object({ id: z.uuid() });
export type DebtPaymentIdInput = z.infer<typeof debtPaymentIdSchema>;

export const contactIdSchema = z.object({ id: z.uuid() });
export type ContactIdInput = z.infer<typeof contactIdSchema>;
