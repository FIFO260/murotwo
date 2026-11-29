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
import { createAccount, updateAccount } from "@/lib/finance/accounts/actions";
import { ACCOUNT_TYPE_OPTIONS } from "@/lib/finance/accounts/labels";
import type { Account } from "@/lib/finance/accounts/queries";
import { createAccountSchema, type AccountType, type CreateAccountInput } from "@/lib/finance/accounts/schemas";
import { useFormDialog } from "@/lib/hooks/useFormDialog";

type AccountFormProps = {
  trigger: ReactNode;
  account?: Account;
};

export function AccountForm({ trigger, account }: AccountFormProps) {
  const isEdit = Boolean(account);

  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<CreateAccountInput>({
    schema: createAccountSchema,
    defaultValues: account
      ? {
          name: account.name,
          type: account.type as AccountType,
          bank: account.bank ?? undefined,
          ibanLast4: account.iban_last4 ?? undefined,
          currency: account.currency,
          openingBalanceCents: account.opening_balance_cents,
        }
      : { currency: "EUR", openingBalanceCents: 0, type: "checking" },
    action: account ? (input) => updateAccount({ ...input, id: account.id }) : createAccount,
  });

  return (
    <GlassDialog open={open} onOpenChange={setOpen}>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {isEdit ? "Upraviť účet" : "Nový účet"}
        </GlassDialogTitle>
        <GlassDialogDescription className="text-sm text-text-muted">
          {isEdit ? "Zmeny sa uložia po potvrdení." : "Pridaj účet, ktorý chceš sledovať."}
        </GlassDialogDescription>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="account-name" className="text-sm text-text-secondary">
              Názov
            </label>
            <GlassInput id="account-name" {...form.register("name")} />
            {form.formState.errors.name && (
              <p className="text-sm text-negative">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="account-type" className="text-sm text-text-secondary">
              Typ účtu
            </label>
            <Controller
              control={form.control}
              name="type"
              render={({ field }) => (
                <GlassSelect value={field.value} onValueChange={field.onChange}>
                  <GlassSelectTrigger id="account-type">
                    <GlassSelectValue />
                  </GlassSelectTrigger>
                  <GlassSelectContent>
                    {ACCOUNT_TYPE_OPTIONS.map((option) => (
                      <GlassSelectItem key={option.value} value={option.value}>
                        {option.label}
                      </GlassSelectItem>
                    ))}
                  </GlassSelectContent>
                </GlassSelect>
              )}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="account-opening-balance" className="text-sm text-text-secondary">
              Počiatočný zostatok
            </label>
            <MoneyInput control={form.control} name="openingBalanceCents" id="account-opening-balance" />
            {form.formState.errors.openingBalanceCents && (
              <p className="text-sm text-negative">{form.formState.errors.openingBalanceCents.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="account-bank" className="text-sm text-text-secondary">
              Banka (nepovinné)
            </label>
            <GlassInput id="account-bank" {...form.register("bank")} />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="account-iban" className="text-sm text-text-secondary">
              Posledné 4 znaky IBAN (nepovinné)
            </label>
            <GlassInput id="account-iban" maxLength={4} {...form.register("ibanLast4")} />
          </div>

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <GlassButton type="submit" variant="primary" disabled={isPending}>
            {isPending ? "Ukladám…" : isEdit ? "Uložiť" : "Vytvoriť účet"}
          </GlassButton>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
