"use client";

import { CategoryDonutRing } from "@/components/finance/charts/lazy";
import type { CategoryBreakdownEntry } from "@/lib/finance/calc/category-breakdown";
import { formatEurCents } from "@/lib/money";

/** Each slice uses the category's own stored color, not a generic chart palette — keeps a category's color consistent across every chart it appears in. */
export function CategoryDonut({ data }: { data: CategoryBreakdownEntry[] }) {
  const totalCents = data.reduce((sum, entry) => sum + entry.amountCents, 0);

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="relative mx-auto h-56 w-56 shrink-0">
        <CategoryDonutRing data={data} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xs text-text-muted">Spolu</span>
          <span className="font-display text-lg font-semibold text-text-primary">{formatEurCents(totalCents)}</span>
        </div>
      </div>
      <ul className="flex flex-1 flex-col gap-1.5">
        {data.map((entry) => (
          <li key={entry.categoryId ?? "none"} className="flex items-center gap-2 text-sm">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="min-w-0 flex-1 truncate text-text-secondary">{entry.name}</span>
            <span className="shrink-0 tabular-nums text-text-primary">{formatEurCents(entry.amountCents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
