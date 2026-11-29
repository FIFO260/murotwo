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
import { RecurrencePicker } from "@/components/finance/RecurrencePicker";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import type { Account } from "@/lib/finance/accounts/queries";
import { sortCategoriesHierarchically } from "@/lib/finance/categories/helpers";
import type { Category } from "@/lib/finance/categories/queries";
import { createRecurringPayment, updateRecurringPayment } from "@/lib/finance/recurring/actions";
import type { RecurringPayment } from "@/lib/finance/recurring/queries";
import {
  createRecurringPaymentSchema,
  type CreateRecurringPaymentInput,
  type RecurringPaymentMode,
} from "@/lib/finance/recurring/schemas";
import { useFormDialog } from "@/lib/hooks/useFormDialog";

const MODE_LABELS: Record<RecurringPaymentMode, string> = {
  remind: "Pripomenúť",
  auto: "Automaticky vytvoriť transakciu",
};

type RecurringPaymentFormProps = {
  trigger: ReactNode;
  accounts: Account[];
  categories: Category[];
  recurringPayment?: RecurringPayment;
};

export function RecurringPaymentForm({ trigger, accounts, categories, recurringPayment }: RecurringPaymentFormProps) {
  const isEdit = Boolean(recurringPayment);
  const expenseCategories = categories.filter((category) => category.kind === "expense");

  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<CreateRecurringPaymentInput>({
    schema: createRecurringPaymentSchema,
    defaultValues: recurringPayment
      ? {
          name: recurringPayment.name,
          amountCents: recurringPayment.amount_cents,
          accountId: recurringPayment.account_id,
          categoryId: recurringPayment.category_id ?? undefined,
          rrule: recurringPayment.rrule,
          nextDue: recurringPayment.next_due,
          mode: recurringPayment.mode as RecurringPaymentMode,
        }
      : { rrule: "", nextDue: toLocalISODate(todayInTimeZone()), amountCents: 0, mode: "remind" },
    action: recurringPayment
      ? (input) => updateRecurringPayment({ ...input, id: recurringPayment.id })
      : createRecurringPayment,
  });

  return (
    <GlassDialog open={open} onOpenChange={setOpen}>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {isEdit ? "Upraviť opakovanú platbu" : "Nová opakovaná platba"}
        </GlassDialogTitle>
        <GlassDialogDescription className="text-sm text-text-muted">
          Predplatné, nájom, poistky a podobné pravidelné platby.
        </GlassDialogDescription>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="recurring-name" className="text-sm text-text-secondary">
              Názov
            </label>
            <GlassInput id="recurring-name" {...form.register("name")} />
            {form.formState.errors.name && (
              <p className="text-sm text-negative">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="recurring-amount" className="text-sm text-text-secondary">
              Suma
            </label>
            <MoneyInput control={form.control} name="amountCents" id="recurring-amount" />
            {form.formState.errors.amountCents && (
              <p className="text-sm text-negative">{form.formState.errors.amountCents.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="recurring-account" className="text-sm text-text-secondary">
              Účet
            </label>
            <Controller
              control={form.control}
              name="accountId"
              render={({ field }) => (
                <GlassSelect value={field.value} onValueChange={field.onChange}>
                  <GlassSelectTrigger id="recurring-account">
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
            <label htmlFor="recurring-category" className="text-sm text-text-secondary">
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
                  <GlassSelectTrigger id="recurring-category">
                    <GlassSelectValue placeholder="Bez kategórie" />
                  </GlassSelectTrigger>
                  <GlassSelectContent>
                    <GlassSelectItem value="none">Bez kategórie</GlassSelectItem>
                    {sortCategoriesHierarchically(expenseCategories).map(({ category, depth }) => (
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
            <span className="text-sm text-text-secondary">Opakovanie</span>
            <RecurrencePicker control={form.control} name="rrule" />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="recurring-next-due" className="text-sm text-text-secondary">
              Najbližšia splatnosť
            </label>
            <GlassInput id="recurring-next-due" type="date" {...form.register("nextDue")} />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="recurring-mode" className="text-sm text-text-secondary">
              Režim
            </label>
            <Controller
              control={form.control}
              name="mode"
              render={({ field }) => (
                <GlassSelect value={field.value} onValueChange={field.onChange}>
                  <GlassSelectTrigger id="recurring-mode">
                    <GlassSelectValue />
                  </GlassSelectTrigger>
                  <GlassSelectContent>
                    {Object.entries(MODE_LABELS).map(([value, label]) => (
                      <GlassSelectItem key={value} value={value}>
                        {label}
                      </GlassSelectItem>
                    ))}
                  </GlassSelectContent>
                </GlassSelect>
              )}
            />
          </div>

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <GlassButton type="submit" variant="primary" disabled={isPending}>
            {isPending ? "Ukladám…" : isEdit ? "Uložiť" : "Vytvoriť platbu"}
          </GlassButton>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
