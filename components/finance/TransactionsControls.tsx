"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";

import {
  GlassButton,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { nextMonthISO, previousMonthISO } from "@/lib/dates";
import { formatMonthLabel } from "@/lib/format";
import type { Account } from "@/lib/finance/accounts/queries";
import { sortCategoriesHierarchically } from "@/lib/finance/categories/helpers";
import type { Category } from "@/lib/finance/categories/queries";

const ALL = "all";

/**
 * Month switcher + simple in-month account/category filters, all driven by
 * the URL query string — navigation re-fetches server-side, no client
 * state to keep in sync. No pagination: a month's transactions are a small
 * enough set to filter client-free, per the shape decision for this page.
 */
export function TransactionsControls({
  month,
  accounts,
  categories,
}: {
  month: string;
  accounts: Account[];
  categories: Category[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function navigate(next: Record<string, string | undefined>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value === undefined) params.delete(key);
      else params.set(key, value);
    }
    router.push(`/financie/transakcie?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <GlassButton
          variant="ghost"
          aria-label="Predchádzajúci mesiac"
          onClick={() => navigate({ month: previousMonthISO(month) })}
        >
          <ChevronLeft className="size-4" />
        </GlassButton>
        <span className="min-w-36 text-center font-display text-lg font-semibold text-text-primary">
          {formatMonthLabel(month)}
        </span>
        <GlassButton
          variant="ghost"
          aria-label="Nasledujúci mesiac"
          onClick={() => navigate({ month: nextMonthISO(month) })}
        >
          <ChevronRight className="size-4" />
        </GlassButton>
      </div>

      <div className="flex flex-wrap gap-2">
        <GlassSelect
          value={searchParams.get("accountId") ?? ALL}
          onValueChange={(value) => navigate({ accountId: value === ALL ? undefined : value })}
        >
          <GlassSelectTrigger aria-label="Účet" className="w-40">
            <GlassSelectValue />
          </GlassSelectTrigger>
          <GlassSelectContent>
            <GlassSelectItem value={ALL}>Všetky účty</GlassSelectItem>
            {accounts.map((account) => (
              <GlassSelectItem key={account.id} value={account.id}>
                {account.name}
              </GlassSelectItem>
            ))}
          </GlassSelectContent>
        </GlassSelect>

        <GlassSelect
          value={searchParams.get("categoryId") ?? ALL}
          onValueChange={(value) => navigate({ categoryId: value === ALL ? undefined : value })}
        >
          <GlassSelectTrigger aria-label="Kategória" className="w-44">
            <GlassSelectValue />
          </GlassSelectTrigger>
          <GlassSelectContent>
            <GlassSelectItem value={ALL}>Všetky kategórie</GlassSelectItem>
            {sortCategoriesHierarchically(categories).map(({ category, depth }) => (
              <GlassSelectItem key={category.id} value={category.id} style={{ paddingLeft: `${1.75 + depth}rem` }}>
                {category.name}
              </GlassSelectItem>
            ))}
          </GlassSelectContent>
        </GlassSelect>
      </div>
    </div>
  );
}
