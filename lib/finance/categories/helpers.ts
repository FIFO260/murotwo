import type { Category } from "@/lib/finance/categories/queries";
import type { CategoryKind } from "@/lib/finance/categories/schemas";

/**
 * Valid parent choices for a category picker: same kind, never itself, and
 * never one of its own descendants (that would create a cycle).
 */
export function getValidParentOptions(
  categories: Category[],
  kind: CategoryKind,
  excludeId?: string,
): Category[] {
  const sameKind = categories.filter((category) => category.kind === kind);
  if (!excludeId) return sameKind;

  const descendantIds = new Set<string>();
  function collectDescendants(parentId: string) {
    for (const category of sameKind) {
      if (category.parent_id === parentId && !descendantIds.has(category.id)) {
        descendantIds.add(category.id);
        collectDescendants(category.id);
      }
    }
  }
  collectDescendants(excludeId);

  return sameKind.filter((category) => category.id !== excludeId && !descendantIds.has(category.id));
}

export type CategoryWithDepth = { category: Category; depth: number };

/**
 * Parent-then-children order (depth-first), for any flat picker list that
 * shouldn't mix parents and children arbitrarily — e.g. a transaction's
 * category select. `categories` is expected pre-sorted by (kind, sort,
 * name), per getCategories()'s query order; this only re-groups by
 * hierarchy, it doesn't re-sort siblings.
 */
export function sortCategoriesHierarchically(categories: Category[]): CategoryWithDepth[] {
  const result: CategoryWithDepth[] = [];

  function addChildren(parentId: string | null, depth: number) {
    for (const category of categories) {
      if (category.parent_id === parentId) {
        result.push({ category, depth });
        addChildren(category.id, depth + 1);
      }
    }
  }

  addChildren(null, 0);
  return result;
}
