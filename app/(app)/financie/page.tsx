import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { CategoryDonut } from "@/components/finance/charts/CategoryDonut";
// Recharts loads only with the charts (lazy.tsx) — not in the page's first-load JS (F7 block A step 5).
import { BalanceAreaChart, CategoryTrendLine, IncomeExpenseBar } from "@/components/finance/charts/lazy";
import { TransactionsList } from "@/components/finance/TransactionsList";
import { GlassButton, GlassCard, ProgressBar, SectionHeader, Skeleton, StatTile } from "@/components/glass";
import { startOfMonthISO, todayInTimeZone } from "@/lib/dates";
import { getAccounts } from "@/lib/finance/accounts/queries";
import { getBudgetsForMonth } from "@/lib/finance/budgets/queries";
import { accountBalanceCents } from "@/lib/finance/calc/balance";
import { budgetStatus, budgetStatusTone } from "@/lib/finance/calc/budget-status";
import { categoryBreakdown } from "@/lib/finance/calc/category-breakdown";
import { monthlySummary } from "@/lib/finance/calc/monthly-summary";
import { excludedCategoryIds } from "@/lib/finance/calc/transfers";
import { getCategories } from "@/lib/finance/categories/queries";
import { getFinanceHistory } from "@/lib/finance/queries";
import { getAllTransactions, getRecentTransactions, getTransactionsForMonth } from "@/lib/finance/transactions/queries";
import { formatEurCents } from "@/lib/money";

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

async function DashboardSection() {
  // This computes "today" before its first await (createClient()'s own
  // connection() guard can't cover a Date() call that already happened
  // earlier in the same synchronous stack) — see lib/finance/queries.ts
  // for the fuller version of this note.
  await connection();
  const month = startOfMonthISO(todayInTimeZone());

  const [accounts, categories, allTransactions, monthTransactions, monthBudgets, recentTransactions, history] =
    await Promise.all([
      getAccounts(),
      getCategories(),
      getAllTransactions(),
      getTransactionsForMonth(month),
      getBudgetsForMonth(month),
      getRecentTransactions(5),
      getFinanceHistory(),
    ]);

  const activeAccounts = accounts.filter((account) => !account.archived);
  const { incomeCents, expenseCents } = monthlySummary(monthTransactions, excludedCategoryIds(categories));
  const budgetCents = monthBudgets.reduce((sum, budget) => sum + budget.amount_cents, 0);
  const spentPercent = budgetCents === 0 ? 0 : (expenseCents / budgetCents) * 100;
  const status = budgetStatus(spentPercent);
  const monthCategoryBreakdown = categoryBreakdown(monthTransactions, categories);

  return (
    <div className="flex flex-col gap-4">
      <GlassCard>
        <SectionHeader level="card" title="Zostatky účtov" />
        {activeAccounts.length === 0 ? (
          // A real link, not the route in the text (F7 block A critique).
          <p className="mt-3 text-sm text-text-muted">
            Zatiaľ žiadne účty.{" "}
            <Link
              href="/financie/ucty"
              className={
                "rounded-sm text-text-primary underline decoration-accent decoration-2 underline-offset-4 " +
                "hover:decoration-text-primary focus-visible:outline-none focus-visible:ring-2 " +
                "focus-visible:ring-[var(--focus-ring)]"
              }
            >
              Pridať prvý účet
            </Link>
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {activeAccounts.map((account) => (
              <StatTile
                key={account.id}
                label={account.name}
                value={accountBalanceCents(
                  account.opening_balance_cents,
                  allTransactions.filter((transaction) => transaction.account_id === account.id),
                )}
                format="eur"
              />
            ))}
          </div>
        )}
      </GlassCard>

      <GlassCard className="flex flex-col gap-3">
        <SectionHeader level="card" title="Tento mesiac" />
        <div className="flex items-baseline gap-2">
          <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">
            {formatEurCents(expenseCents)}
          </p>
          <p className="text-sm text-text-muted">z {formatEurCents(budgetCents)} rozpočtu</p>
        </div>
        <ProgressBar value={Math.min(spentPercent, 100)} tone={budgetStatusTone(status)} label="Minuté z rozpočtu tento mesiac" />
        <p className="text-sm text-text-muted">Príjem {formatEurCents(incomeCents)}</p>
      </GlassCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard>
          <SectionHeader level="card" title="Podľa kategórie" description="Tento mesiac" />
          <div className="mt-3">
            {monthCategoryBreakdown.length === 0 ? (
              <p className="text-sm text-text-muted">Tento mesiac zatiaľ žiadne výdavky.</p>
            ) : (
              <CategoryDonut data={monthCategoryBreakdown} />
            )}
          </div>
        </GlassCard>
        <GlassCard>
          <SectionHeader level="card" title="Príjem vs. výdavok" description="Posledných 6 mesiacov" />
          <div className="mt-3">
            <IncomeExpenseBar data={history.incomeExpenseByMonth} />
          </div>
        </GlassCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard>
          <SectionHeader level="card" title="Vývoj zostatku" description="Posledných 30 dní" />
          <div className="mt-3">
            <BalanceAreaChart data={history.balanceHistory} />
          </div>
        </GlassCard>
        <GlassCard>
          <SectionHeader level="card" title="Trend kategórií" description="Posledných 6 mesiacov" />
          <div className="mt-3">
            {history.categoryTrend.series.length === 0 ? (
              <p className="text-sm text-text-muted">Zatiaľ nedosť dát na trend.</p>
            ) : (
              <CategoryTrendLine data={history.categoryTrend.data} series={history.categoryTrend.series} />
            )}
          </div>
        </GlassCard>
      </div>

      <GlassCard className="flex flex-col gap-3">
        <SectionHeader
          level="card"
          title="Posledné transakcie"
          action={
            <Link href="/financie/transakcie">
              <GlassButton variant="ghost">Zobraziť všetko</GlassButton>
            </Link>
          }
        />
        <TransactionsList transactions={recentTransactions} accounts={accounts} categories={categories} />
      </GlassCard>
    </div>
  );
}

export default function FinanceDashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Financie" description="Prehľad účtov, tohtomesačných financií a posledných transakcií." />


      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardSection />
      </Suspense>
    </div>
  );
}
