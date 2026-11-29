"use client";

import { Slot } from "radix-ui";
import type { ReactNode } from "react";
import { Controller } from "react-hook-form";
import { useState } from "react";
import { z } from "zod";

import {
  GlassButton,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { MoneyInput } from "@/components/finance/MoneyInput";
import { ResponsiveFormOverlay } from "@/components/finance/ResponsiveFormOverlay";
import type { Account } from "@/lib/finance/accounts/queries";
import { sortCategoriesHierarchically } from "@/lib/finance/categories/helpers";
import type { Category } from "@/lib/finance/categories/queries";
import type { CategoryKind } from "@/lib/finance/categories/schemas";
import { createTransaction, updateTransaction } from "@/lib/finance/transactions/actions";
import { createTransactionSchema } from "@/lib/finance/transactions/schemas";
import type { Transaction } from "@/lib/finance/transactions/queries";
import { useFormDialog } from "@/lib/hooks/useFormDialog";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";

// The form always collects a positive magnitude — the Výdavok/Príjem toggle
// (defaulting from the category's kind, but overridable) decides the sign
// applied just before calling the server action. This is what lets a
// refund stay a positive amount under an expense category without the
// amount field itself ever showing a minus sign the person has to type.
const transactionFormSchema = createTransactionSchema.extend({
  amountCents: z
    .number({ error: "Zadaj platnú sumu." })
    .int()
    .positive({ error: "Suma musí byť kladná." }),
});
type TransactionFormValues = z.infer<typeof transactionFormSchema>;

type TransactionFormProps = {
  trigger: ReactNode;
  accounts: Account[];
  categories: Category[];
  transaction?: Transaction;
  /** Edit mode: the row's other actions (repeat, delete), under Uložiť — the phone row itself has no buttons. */
  secondaryActions?: ReactNode;
};

export function TransactionForm({
  trigger,
  accounts,
  categories,
  transaction,
  secondaryActions,
}: TransactionFormProps) {
  const isEdit = Boolean(transaction);
  const [sign, setSign] = useState<CategoryKind>(
    transaction ? (transaction.amount_cents < 0 ? "expense" : "income") : "expense",
  );

  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<TransactionFormValues>({
    schema: transactionFormSchema,
    defaultValues: transaction
      ? {
          accountId: transaction.account_id,
          date: transaction.date,
          amountCents: Math.abs(transaction.amount_cents),
          description: transaction.description ?? undefined,
          counterparty: transaction.counterparty ?? undefined,
          categoryId: transaction.category_id ?? undefined,
          note: transaction.note ?? undefined,
        }
      : { date: toLocalISODate(todayInTimeZone()), amountCents: 0 },
    action: (values) => {
      const signedPayload = { ...values, amountCents: sign === "expense" ? -values.amountCents : values.amountCents };
      return transaction ? updateTransaction({ ...signedPayload, id: transaction.id }) : createTransaction(signedPayload);
    },
  });

  function selectSign(next: CategoryKind) {
    setSign(next);
    form.setValue("categoryId", undefined);
  }

  const categoryOptions = categories.filter((category) => category.kind === sign);

  return (
    <>
      {/* A sheet on the phone, a dialog with a mouse (ResponsiveFormOverlay) — the row that opens it is the
          trigger (F7 block A). */}
      <Slot.Root onClick={() => setOpen(true)}>{trigger}</Slot.Root>
      <ResponsiveFormOverlay
        open={open}
        onClose={() => setOpen(false)}
        title={isEdit ? "Upraviť transakciu" : "Nová transakcia"}
        description={isEdit ? "Zmeny sa uložia po potvrdení." : "Zaznamenaj príjem alebo výdavok."}
      >
        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex gap-2">
            <GlassButton
              type="button"
              variant={sign === "expense" ? "primary" : "secondary"}
              className="flex-1"
              onClick={() => selectSign("expense")}
            >
              Výdavok
            </GlassButton>
            <GlassButton
              type="button"
              variant={sign === "income" ? "primary" : "secondary"}
              className="flex-1"
              onClick={() => selectSign("income")}
            >
              Príjem
            </GlassButton>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transaction-amount" className="text-sm text-text-secondary">
              Suma
            </label>
            <MoneyInput control={form.control} name="amountCents" id="transaction-amount" />
            {form.formState.errors.amountCents && (
              <p className="text-sm text-negative">{form.formState.errors.amountCents.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transaction-date" className="text-sm text-text-secondary">
              Dátum
            </label>
            <GlassInput id="transaction-date" type="date" {...form.register("date")} />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transaction-account" className="text-sm text-text-secondary">
              Účet
            </label>
            <Controller
              control={form.control}
              name="accountId"
              render={({ field }) => (
                <GlassSelect value={field.value} onValueChange={field.onChange}>
                  <GlassSelectTrigger id="transaction-account">
                    <GlassSelectValue placeholder="Vyber účet" />
                  </GlassSelectTrigger>
                  <GlassSelectContent>
                    {accounts.map((account) => (
                      <GlassSelectItem key={account.id} value={account.id}>
                        {account.name}
                        {account.archived ? " (archivovaný)" : ""}
                      </GlassSelectItem>
                    ))}
                  </GlassSelectContent>
                </GlassSelect>
              )}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transaction-category" className="text-sm text-text-secondary">
              Kategória (nepovinné)
            </label>
            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <GlassSelect
                  value={field.value ?? "none"}
                  onValueChange={(value) => field.onChange(value === "none" ? undefined : value)}
                >
                  <GlassSelectTrigger id="transaction-category">
                    <GlassSelectValue placeholder="Bez kategórie" />
                  </GlassSelectTrigger>
                  <GlassSelectContent>
                    <GlassSelectItem value="none">Bez kategórie</GlassSelectItem>
                    {sortCategoriesHierarchically(categoryOptions).map(({ category, depth }) => (
                      <GlassSelectItem
                        key={category.id}
                        value={category.id}
                        style={{ paddingLeft: `${1.75 + depth}rem` }}
                      >
                        {category.name}
                      </GlassSelectItem>
                    ))}
                  </GlassSelectContent>
                </GlassSelect>
              )}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transaction-description" className="text-sm text-text-secondary">
              Popis (nepovinné)
            </label>
            <GlassInput id="transaction-description" {...form.register("description")} />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transaction-counterparty" className="text-sm text-text-secondary">
              Protistrana (nepovinné)
            </label>
            <GlassInput id="transaction-counterparty" {...form.register("counterparty")} />
          </div>

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <GlassButton type="submit" variant="primary" disabled={isPending}>
            {isPending ? "Ukladám…" : isEdit ? "Uložiť" : "Pridať transakciu"}
          </GlassButton>
        </form>
        {secondaryActions && <div className="mt-3 flex flex-wrap justify-between gap-2">{secondaryActions}</div>}
      </ResponsiveFormOverlay>
    </>
  );
}
