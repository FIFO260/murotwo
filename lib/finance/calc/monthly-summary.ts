import { excludeNonSpending } from "@/lib/finance/calc/transfers";

type Transaction = { amount_cents: number; transfer_group_id: string | null; category_id?: string | null };

/** `excludedCategories` = excludedCategoryIds(categories) — debt transactions count like transfers: not at all. */
export function monthlySummary(
  transactions: Transaction[],
  excludedCategories: ReadonlySet<string> = new Set(),
): { incomeCents: number; expenseCents: number } {
  const real = excludeNonSpending(transactions, excludedCategories);

  let incomeCents = 0;
  let expenseCents = 0;
  for (const transaction of real) {
    if (transaction.amount_cents > 0) incomeCents += transaction.amount_cents;
    else expenseCents += -transaction.amount_cents;
  }

  return { incomeCents, expenseCents };
}
