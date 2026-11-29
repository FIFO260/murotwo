import { z } from "zod";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Neplatný dátum." });

export const createTransactionSchema = z.object({
  accountId: z.uuid(),
  date: isoDateSchema,
  amountCents: z
    .number({ error: "Zadaj platnú sumu." })
    .int()
    .refine((value) => value !== 0, { error: "Suma nemôže byť nula." }),
  description: z.string().max(200, { error: "Popis je príliš dlhý." }).optional(),
  counterparty: z.string().max(120, { error: "Protistrana je príliš dlhá." }).optional(),
  categoryId: z.uuid().optional(),
  note: z.string().max(500, { error: "Poznámka je príliš dlhá." }).optional(),
});
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

export const updateTransactionSchema = createTransactionSchema.extend({ id: z.uuid() });
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;

export const deleteTransactionSchema = z.object({ id: z.uuid() });
export type DeleteTransactionInput = z.infer<typeof deleteTransactionSchema>;

export const createTransferSchema = z
  .object({
    fromAccountId: z.uuid(),
    toAccountId: z.uuid(),
    amountCents: z
      .number({ error: "Zadaj platnú sumu." })
      .int()
      .positive({ error: "Suma prevodu musí byť kladná." }),
    date: isoDateSchema,
    description: z.string().optional(),
  })
  .refine((data) => data.fromAccountId !== data.toAccountId, {
    error: "Vyber dva rôzne účty.",
    path: ["toAccountId"],
  });
export type CreateTransferInput = z.infer<typeof createTransferSchema>;

export const deleteTransferSchema = z.object({ transferGroupId: z.uuid() });
export type DeleteTransferInput = z.infer<typeof deleteTransferSchema>;
