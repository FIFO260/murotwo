"use client";

import { Pencil, Plus, Trash2, Wallet } from "lucide-react";
import Link from "next/link";

import { BudgetForm } from "@/components/finance/BudgetForm";
import { CategoryIcon } from "@/components/finance/CategoryIcon";
import { EmptyState, GlassBadge, GlassButton, GlassCard, GlassList, ProgressBar } from "@/components/glass";
import type { Budget } from "@/lib/finance/budgets/queries";
import { deleteBudget } from "@/lib/finance/budgets/actions";
import { budgetStatus, budgetStatusTone, type BudgetStatus } from "@/lib/finance/calc/budget-status";
import type { CategoryBreakdownEntry } from "@/lib/finance/calc/category-breakdown";
import { effectiveBudgetCents } from "@/lib/finance/calc/rollover";
import { sortCategoriesHierarchically } from "@/lib/finance/categories/helpers";
import type { Category } from "@/lib/finance/categories/queries";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { formatEurCents } from "@/lib/money";

const BUDGET_STATUS_LABELS: Record<BudgetStatus, string> = {
  good: "V poriadku",
  warning: "Blíži sa limit",
  critical: "Takmer vyčerpaný",
  exceeded: "Prekročené",
};

function findAmount(entries: CategoryBreakdownEntry[], categoryId: string): number {
  return entries.find((entry) => entry.categoryId === categoryId)?.amountCents ?? 0;
}

function BudgetRow({
  category,
  month,
  budget,
  previousMonthBudget,
  spentCents,
  previousMonthSpentCents,
  depth,
}: {
  category: Category;
  month: string;
  budget?: Budget;
  previousMonthBudget?: Budget;
  spentCents: number;
  previousMonthSpentCents: number;
  depth: number;
}) {
  const remove = useServerAction(deleteBudget, { successMessage: "Rozpočet zmazaný." });

  if (!budget) {
    return (
      <li className="flex items-center gap-3 rounded-glass-sm px-2 py-2 text-sm" style={{ paddingLeft: `${0.5 + depth}rem` }}>
        <CategoryIcon name={category.icon} color={category.color} className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-text-secondary">{category.name}</span>
        <BudgetForm
          category={category}
          month={month}
          trigger={
            <GlassButton variant="ghost">
              <Plus className="size-4" />
              Nastaviť rozpočet
            </GlassButton>
          }
        />
      </li>
    );
  }

  const effectiveCents = effectiveBudgetCents(
    { amountCents: budget.amount_cents, rollover: budget.rollover },
    previousMonthBudget
      ? { amountCents: previousMonthBudget.amount_cents, spentCents: previousMonthSpentCents }
      : null,
  );
  const spentPercent = effectiveCents === 0 ? 0 : (spentCents / effectiveCents) * 100;
  const status = budgetStatus(spentPercent);
  const tone = budgetStatusTone(status);

  return (
    <li className="flex flex-col gap-2 rounded-glass-sm px-2 py-2 text-sm" style={{ paddingLeft: `${0.5 + depth}rem` }}>
      <div className="flex items-center gap-3">
        <CategoryIcon name={category.icon} color={category.color} className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-text-primary">{category.name}</span>
        <span className="shrink-0 tabular-nums text-text-muted">
          {formatEurCents(spentCents)} z {formatEurCents(effectiveCents)}
        </span>
        <GlassBadge tone={tone}>{BUDGET_STATUS_LABELS[status]}</GlassBadge>
        <BudgetForm
          category={category}
          month={month}
          budget={budget}
          trigger={
            <GlassButton variant="icon" aria-label="Upraviť rozpočet">
              <Pencil className="size-4" />
            </GlassButton>
          }
        />
        <GlassButton
          variant="icon"
          aria-label="Zmazať rozpočet"
          disabled={remove.isPending}
          onClick={() => remove.run({ id: budget.id })}
        >
          <Trash2 className="size-4" />
        </GlassButton>
      </div>
      <ProgressBar value={Math.min(spentPercent, 100)} tone={tone} label={`${category.name}: minuté z rozpočtu`} />
    </li>
  );
}

export function BudgetsList({
  month,
  categories,
  budgets,
  previousMonthBudgets,
  spendByCategory,
  previousMonthSpendByCategory,
}: {
  month: string;
  categories: Category[];
  budgets: Budget[];
  previousMonthBudgets: Budget[];
  spendByCategory: CategoryBreakdownEntry[];
  previousMonthSpendByCategory: CategoryBreakdownEntry[];
}) {
  if (categories.length === 0) {
    return (
      <GlassCard>
        <EmptyState
          icon={Wallet}
          title="Žiadne výdavkové kategórie"
          description="Rozpočet sa nastavuje kategóriám výdavkov — najprv si nejakú pridaj."
          // A real link, not the route in the text (F7 block A critique).
          action={
            <Link
              href="/financie/kategorie"
              className={
                "rounded-sm text-sm text-text-primary underline decoration-accent decoration-2 underline-offset-4 " +
                "hover:decoration-text-primary focus-visible:outline-none focus-visible:ring-2 " +
                "focus-visible:ring-[var(--focus-ring)]"
              }
            >
              Pridať kategóriu
            </Link>
          }
        />
      </GlassCard>
    );
  }

  return (
    <GlassCard>
      <GlassList>
        {sortCategoriesHierarchically(categories).map(({ category, depth }) => (
          <BudgetRow
            key={category.id}
            category={category}
            month={month}
            depth={depth}
            budget={budgets.find((b) => b.category_id === category.id)}
            previousMonthBudget={previousMonthBudgets.find((b) => b.category_id === category.id)}
            spentCents={findAmount(spendByCategory, category.id)}
            previousMonthSpentCents={findAmount(previousMonthSpendByCategory, category.id)}
          />
        ))}
      </GlassList>
    </GlassCard>
  );
}
