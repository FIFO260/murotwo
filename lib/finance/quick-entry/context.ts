import { sortCategoriesHierarchically } from "@/lib/finance/categories/helpers";
import type { Category } from "@/lib/finance/categories/queries";
import {
  buildSuggestions,
  defaultAccountId,
  frequentEntries,
  type FrequentEntry,
  type HistoryEntry,
  type QuickEntryAccount,
  type Suggestion,
} from "@/lib/finance/quick-entry/suggest";

export type QuickEntryAccountOption = { id: string; name: string };
export type QuickEntryCategoryOption = { id: string; label: string; kind: "expense" | "income" };

/** Everything the quick-entry overlay needs — precomputed, never the raw history. */
export type QuickEntryContext = {
  todayISO: string;
  accounts: QuickEntryAccountOption[];
  categories: QuickEntryCategoryOption[];
  suggestions: Suggestion[];
  repeats: FrequentEntry[];
  defaultAccountId: string | null;
};

export const QUICK_ENTRY_REPEATS = 4;

/** "Jedlo › Potraviny" labels in parent-then-children order, so one select can list the whole tree. */
export function categoryOptions(categories: Category[]): QuickEntryCategoryOption[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return sortCategoriesHierarchically(categories).map(({ category }) => {
    const path = [category.name];
    for (let parent = category.parent_id; parent; parent = byId.get(parent)?.parent_id ?? null) {
      const parentCategory = byId.get(parent);
      if (!parentCategory) break;
      path.unshift(parentCategory.name);
    }
    return { id: category.id, label: path.join(" › "), kind: category.kind as "expense" | "income" };
  });
}

export function buildQuickEntryContext(
  history: HistoryEntry[],
  accounts: (QuickEntryAccount & { name: string })[],
  categories: Category[],
  todayISO: string,
): QuickEntryContext {
  const active = accounts.filter((account) => !account.archived);
  const activeIds = new Set(active.map((account) => account.id));
  const options = categoryOptions(categories);
  const categoryIds = new Set(options.map((option) => option.id));

  // A suggestion may point at an account archived since, or a category deleted since — the
  // form must never preselect something it can't save.
  const clean = <T extends { accountId: string; categoryId: string | null }>(item: T) => ({
    ...item,
    categoryId: item.categoryId !== null && categoryIds.has(item.categoryId) ? item.categoryId : null,
  });

  return {
    todayISO,
    accounts: active.map((account) => ({ id: account.id, name: account.name })),
    categories: options,
    suggestions: buildSuggestions(history, todayISO).map(clean),
    repeats: frequentEntries(history, todayISO, QUICK_ENTRY_REPEATS)
      .filter((entry) => activeIds.has(entry.accountId))
      .map(clean),
    defaultAccountId: defaultAccountId(history, accounts),
  };
}
