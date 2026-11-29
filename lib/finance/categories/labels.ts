import type { CategoryKind } from "@/lib/finance/categories/schemas";

export const CATEGORY_KIND_LABELS: Record<CategoryKind, string> = {
  income: "Príjem",
  expense: "Výdavok",
};
