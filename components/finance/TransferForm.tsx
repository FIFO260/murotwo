"use client";

import { Controller } from "react-hook-form";
import type { ReactNode } from "react";

import {
  GlassButton,
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { MoneyInput } from "@/components/finance/MoneyInput";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import type { Account } from "@/lib/finance/accounts/queries";
import { createTransfer } from "@/lib/finance/transactions/actions";
import { createTransferSchema, type CreateTransferInput } from "@/lib/finance/transactions/schemas";
import { useFormDialog } from "@/lib/hooks/useFormDialog";

type TransferFormProps = {
  trigger: ReactNode;
  accounts: Account[];
};

export function TransferForm({ trigger, accounts }: TransferFormProps) {
  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<CreateTransferInput>({
    schema: createTransferSchema,
    defaultValues: { date: toLocalISODate(todayInTimeZone()), amountCents: 0 },
    action: createTransfer,
  });

  return (
    <GlassDialog open={open} onOpenChange={setOpen}>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">Nový prevod</GlassDialogTitle>
        <GlassDialogDescription className="text-sm text-text-muted">
          Prevod medzi vlastnými účtami sa nepočíta ako príjem ani výdavok.
        </GlassDialogDescription>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="transfer-from" className="text-sm text-text-secondary">
              Z účtu
            </label>
            <Controller
              control={form.control}
              name="fromAccountId"
              render={({ field }) => (
                <GlassSelect value={field.value} onValueChange={field.onChange}>
                  <GlassSelectTrigger id="transfer-from">
                    <GlassSelectValue placeholder="Vyber účet" />
                  </GlassSelectTrigger>
                  <GlassSelectContent>
                    {accounts.map((account) => (
                      <GlassSelectItem key={account.id} value={account.id}>
                        {account.name}
                      </GlassSelectItem>
                    ))}
                  </GlassSelectContent>
                </GlassSelect>
              )}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transfer-to" className="text-sm text-text-secondary">
              Na účet
            </label>
            <Controller
              control={form.control}
              name="toAccountId"
              render={({ field }) => (
                <GlassSelect value={field.value} onValueChange={field.onChange}>
                  <GlassSelectTrigger id="transfer-to">
                    <GlassSelectValue placeholder="Vyber účet" />
                  </GlassSelectTrigger>
                  <GlassSelectContent>
                    {accounts.map((account) => (
                      <GlassSelectItem key={account.id} value={account.id}>
                        {account.name}
                      </GlassSelectItem>
                    ))}
                  </GlassSelectContent>
                </GlassSelect>
              )}
            />
            {form.formState.errors.toAccountId && (
              <p className="text-sm text-negative">{form.formState.errors.toAccountId.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transfer-amount" className="text-sm text-text-secondary">
              Suma
            </label>
            <MoneyInput control={form.control} name="amountCents" id="transfer-amount" />
            {form.formState.errors.amountCents && (
              <p className="text-sm text-negative">{form.formState.errors.amountCents.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transfer-date" className="text-sm text-text-secondary">
              Dátum
            </label>
            <GlassInput id="transfer-date" type="date" {...form.register("date")} />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="transfer-description" className="text-sm text-text-secondary">
              Popis (nepovinné)
            </label>
            <GlassInput id="transfer-description" {...form.register("description")} />
          </div>

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <GlassButton type="submit" variant="primary" disabled={isPending}>
            {isPending ? "Ukladám…" : "Vytvoriť prevod"}
          </GlassButton>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
