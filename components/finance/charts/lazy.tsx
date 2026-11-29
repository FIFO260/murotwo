"use client";

import dynamic from "next/dynamic";

/**
 * The Financie overview's charts, loaded only when that page renders them (F7 block A step 5): Recharts was ~130 KB
 * of the route's first-load JS, and the charts sit below the fold on a phone. Each placeholder has exactly the
 * chart's size — 220 px tall, the donut ring's 224 px square — so nothing moves when a chart arrives.
 */
function ChartSpace({ className }: { className: string }) {
  return <div aria-hidden className={className} />;
}

export const IncomeExpenseBar = dynamic(
  () => import("@/components/finance/charts/IncomeExpenseBar").then((module) => module.IncomeExpenseBar),
  { ssr: false, loading: () => <ChartSpace className="h-[220px] w-full" /> },
);

export const BalanceAreaChart = dynamic(
  () => import("@/components/finance/charts/BalanceAreaChart").then((module) => module.BalanceAreaChart),
  { ssr: false, loading: () => <ChartSpace className="h-[220px] w-full" /> },
);

export const CategoryTrendLine = dynamic(
  () => import("@/components/finance/charts/CategoryTrendLine").then((module) => module.CategoryTrendLine),
  { ssr: false, loading: () => <ChartSpace className="h-[220px] w-full" /> },
);

/** The donut's ring only — its legend and total render at once (CategoryDonut). Fills the parent's 224 px box. */
export const CategoryDonutRing = dynamic(
  () => import("@/components/finance/charts/CategoryDonutRing").then((module) => module.CategoryDonutRing),
  { ssr: false, loading: () => <ChartSpace className="size-full" /> },
);
