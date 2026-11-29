"use client";

import type { ReactNode } from "react";

import {
  GlassButton,
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
  GlassDialogTrigger,
} from "@/components/glass";
import { MoneyInput } from "@/components/finance/MoneyInput";
import { upsertBudget } from "@/lib/finance/budgets/actions";
import type { Budget } from "@/lib/finance/budgets/queries";
import { upsertBudgetSchema, type UpsertBudgetInput } from "@/lib/finance/budgets/schemas";
import type { Category } from "@/lib/finance/categories/queries";
import { useFormDialog } from "@/lib/hooks/useFormDialog";

type BudgetFormProps = {
  trigger: ReactNode;
  category: Category;
  month: string;
  budget?: Budget;
};

export function BudgetForm({ trigger, category, month, budget }: BudgetFormProps) {
  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<UpsertBudgetInput>({
    schema: upsertBudgetSchema,
    defaultValues: {
      categoryId: category.id,
      month,
      amountCents: budget?.amount_cents ?? 0,
      rollover: budget?.rollover ?? false,
    },
    action: upsertBudget,
  });

  return (
    <GlassDialog open={open} onOpenChange={setOpen}>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">Rozpočet — {category.name}</GlassDialogTitle>
        <GlassDialogDescription className="text-sm text-text-muted">
          Mesačný limit pre túto kategóriu.
        </GlassDialogDescription>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="budget-amount" className="text-sm text-text-secondary">
              Limit
            </label>
            <MoneyInput control={form.control} name="amountCents" id="budget-amount" />
            {form.formState.errors.amountCents && (
              <p className="text-sm text-negative">{form.formState.errors.amountCents.message}</p>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm text-text-secondary">
            <input type="checkbox" className="size-4 accent-accent" {...form.register("rollover")} />
            Preniesť nevyčerpané do ďalšieho mesiaca
          </label>

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <GlassButton type="submit" variant="primary" disabled={isPending}>
            {isPending ? "Ukladám…" : "Uložiť rozpočet"}
          </GlassButton>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
