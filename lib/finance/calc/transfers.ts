import type { Tables } from "@/lib/types/database";

type Transaction = Tables<"transactions">;

/** A transfer leg between the user's own accounts — the pair shares transfer_group_id. */
export function isTransfer(transaction: Pick<Transaction, "transfer_group_id">): boolean {
  return transaction.transfer_group_id != null;
}

/** Drops transfer legs — used wherever a total must reflect only real income/expense. */
export function excludeTransfers<T extends Pick<Transaction, "transfer_group_id">>(transactions: T[]): T[] {
  return transactions.filter((transaction) => !isTransfer(transaction));
}

/**
 * The app's own categories (F6): "Dlhy" and "Investície" move money but are
 * neither income nor spending — dividends count in the portfolio's gain instead.
 */
export function excludedCategoryIds(categories: { id: string; system_key?: string | null }[]): Set<string> {
  return new Set(categories.filter((category) => category.system_key != null).map((category) => category.id));
}

/** Drops transfer legs and debt/investment transactions — what's left is real income/expense (the owner, 24. 11. 2026). */
export function excludeNonSpending<T extends Pick<Transaction, "transfer_group_id"> & { category_id?: string | null }>(
  transactions: T[],
  excludedCategories: ReadonlySet<string>,
): T[] {
  return excludeTransfers(transactions).filter(
    (transaction) => !transaction.category_id || !excludedCategories.has(transaction.category_id),
  );
}
