import { connection } from "next/server";
import { Suspense } from "react";

import { BudgetsList } from "@/components/finance/BudgetsList";
import { BudgetsMonthSwitcher } from "@/components/finance/BudgetsMonthSwitcher";
import { SectionHeader, Skeleton } from "@/components/glass";
import { previousMonthISO, startOfMonthISO, todayInTimeZone } from "@/lib/dates";
import { getBudgetsForMonth } from "@/lib/finance/budgets/queries";
import { categoryBreakdown } from "@/lib/finance/calc/category-breakdown";
import { getCategories } from "@/lib/finance/categories/queries";
import { getTransactionsForMonth } from "@/lib/finance/transactions/queries";

type BudgetsPageProps = {
  searchParams: Promise<{ month?: string }>;
};

function BudgetsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
    </div>
  );
}

async function BudgetsSection({ month }: { month: string }) {
  const previousMonth = previousMonthISO(month);

  const [categories, thisMonthBudgets, previousMonthBudgets, thisMonthTransactions, previousMonthTransactions] =
    await Promise.all([
      getCategories(),
      getBudgetsForMonth(month),
      getBudgetsForMonth(previousMonth),
      getTransactionsForMonth(month),
      getTransactionsForMonth(previousMonth),
    ]);

  // "Dlhy" isn't spending, so it gets no budget (F6 A6).
  const expenseCategories = categories.filter((category) => category.kind === "expense" && !category.system_key);

  return (
    <BudgetsList
      month={month}
      categories={expenseCategories}
      budgets={thisMonthBudgets}
      previousMonthBudgets={previousMonthBudgets}
      spendByCategory={categoryBreakdown(thisMonthTransactions, categories)}
      previousMonthSpendByCategory={categoryBreakdown(previousMonthTransactions, categories)}
    />
  );
}

/** searchParams and "today" under <Suspense>, so the page shell prerenders (F6 A10). */
async function BudgetsContent({ searchParams }: BudgetsPageProps) {
  // Awaiting searchParams alone isn't sufficient to clear the Date.now()
  // Cache Components check before the todayInTimeZone() fallback below —
  // only connection() reliably does (see lib/finance/queries.ts).
  await connection();
  const params = await searchParams;
  const month = params.month ?? startOfMonthISO(todayInTimeZone());

  return (
    <>
      <BudgetsMonthSwitcher month={month} />
      <Suspense fallback={<BudgetsSkeleton />}>
        <BudgetsSection month={month} />
      </Suspense>
    </>
  );
}

export default function BudgetsPage(props: BudgetsPageProps) {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Rozpočty" description="Mesačný limit pre každú výdavkovú kategóriu." />
      <Suspense fallback={<BudgetsSkeleton />}>
        <BudgetsContent {...props} />
      </Suspense>
    </div>
  );
}
