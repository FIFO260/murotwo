import { excludedCategoryIds, excludeNonSpending } from "@/lib/finance/calc/transfers";

type Transaction = {
  amount_cents: number;
  category_id: string | null;
  transfer_group_id: string | null;
};

type Category = { id: string; name: string; color: string; system_key?: string | null };

export type CategoryBreakdownEntry = {
  categoryId: string | null;
  name: string;
  color: string;
  amountCents: number;
  percent: number;
};

const UNCATEGORIZED_COLOR = "#94a3b8";

/** Expense-only, transfers and debt transactions excluded, percent of this month's total expense per category. */
export function categoryBreakdown(transactions: Transaction[], categories: Category[]): CategoryBreakdownEntry[] {
  const expenses = excludeNonSpending(transactions, excludedCategoryIds(categories)).filter((transaction) => transaction.amount_cents < 0);

  const amountByCategory = new Map<string | null, number>();
  for (const transaction of expenses) {
    const key = transaction.category_id;
    amountByCategory.set(key, (amountByCategory.get(key) ?? 0) + Math.abs(transaction.amount_cents));
  }

  const total = [...amountByCategory.values()].reduce((sum, amount) => sum + amount, 0);

  const entries: CategoryBreakdownEntry[] = [...amountByCategory.entries()].map(([categoryId, amountCents]) => {
    const category = categoryId ? categories.find((c) => c.id === categoryId) : undefined;
    return {
      categoryId,
      name: category?.name ?? "Bez kategórie",
      color: category?.color ?? UNCATEGORIZED_COLOR,
      amountCents,
      percent: total === 0 ? 0 : (amountCents / total) * 100,
    };
  });

  return entries.sort((a, b) => b.amountCents - a.amountCents);
}
