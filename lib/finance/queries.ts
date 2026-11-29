import "server-only";

import { addDays } from "date-fns";
import { connection } from "next/server";
import { cache } from "react";

import {
  daysBetweenISO,
  lastNDaysISO,
  lastNMonthsISO,
  startOfMonthISO,
  toLocalISODate,
  todayInTimeZone,
} from "@/lib/dates";
import { getActiveAccounts } from "@/lib/finance/accounts/queries";
import { getBudgetsForMonth } from "@/lib/finance/budgets/queries";
import { categoryBreakdown } from "@/lib/finance/calc/category-breakdown";
import { monthlySummary } from "@/lib/finance/calc/monthly-summary";
import { excludedCategoryIds } from "@/lib/finance/calc/transfers";
import { percentChange } from "@/lib/finance/calc/mom-change";
import { netDebtCentsAt } from "@/lib/finance/calc/debts";
import { netWorthDailyTotals } from "@/lib/finance/calc/net-worth-history";
import { getCategories } from "@/lib/finance/categories/queries";
import { getDebtReminders, getDebtsData } from "@/lib/finance/debts/queries";
import { getInvestmentsData } from "@/lib/finance/investments/queries";
import type { CategoryTrendPoint, CategoryTrendSeries } from "@/components/finance/charts/CategoryTrendLine";
import type { IncomeExpensePoint } from "@/components/finance/charts/IncomeExpenseBar";
import type { BalancePoint } from "@/components/finance/charts/BalanceAreaChart";
import { getRecurringPayments } from "@/lib/finance/recurring/queries";
import { getAllTransactions, getTransactionsForMonth } from "@/lib/finance/transactions/queries";
import type { FinanceMonthSummary, NetWorth, PortfolioSummary, UpcomingPayment } from "@/types/overview";

const NET_WORTH_HISTORY_DAYS = 8;
const PORTFOLIO_SPARKLINE_DAYS = 30;
const UPCOMING_PAYMENTS_HORIZON_DAYS = 7;
const CHART_HISTORY_MONTHS = 6;
const BALANCE_CHART_DAYS = 30;
const TOP_TREND_CATEGORIES = 5;

/**
 * This month's finance snapshot for the Overview card and the /financie
 * dashboard. `budgetCents` is a plain sum of this month's own budget rows
 * — rollover's one-month spill-over is detail that belongs on
 * /financie/rozpocty where it's actually actionable, not in this coarse
 * summary.
 *
 * Every function in this file computes "today" before its first await, so
 * each needs its own `connection()` first — it must run before that
 * synchronous Date computation, not just somewhere inside the function
 * (lib/supabase/server.ts#createClient() guards its own internals, but
 * can't retroactively cover a Date() call that already happened earlier
 * in the same synchronous stack).
 */
export async function getFinanceMonthSummary(): Promise<FinanceMonthSummary> {
  await connection();
  const month = startOfMonthISO(todayInTimeZone());
  const [transactions, budgets, categories] = await Promise.all([
    getTransactionsForMonth(month),
    getBudgetsForMonth(month),
    getCategories(),
  ]);

  const { incomeCents, expenseCents } = monthlySummary(transactions, excludedCategoryIds(categories));
  const budgetCents = budgets.reduce((sum, budget) => sum + budget.amount_cents, 0);
  const spentPercent = budgetCents === 0 ? 0 : (expenseCents / budgetCents) * 100;

  return { incomeCents, expenseCents, budgetCents, spentPercent };
}

/**
 * The portfolio as the Overview needs it: today's totals and a daily value
 * for the last 30 days. React cache() — the net worth and portfolio cards
 * stream separately but share one load per request.
 */
const getOverviewPortfolio = cache(async (todayISO: string) =>
  getInvestmentsData(todayISO, lastNDaysISO(PORTFOLIO_SPARKLINE_DAYS, todayInTimeZone())),
);

/**
 * Net worth = accounts + portfolio + owed to me − owed by me (F6 A9), with an
 * 8-day history for the sparkline/change badge and the split for the card.
 */
export async function getNetWorth(): Promise<NetWorth> {
  await connection();
  const todayISO = toLocalISODate(todayInTimeZone());
  const days = lastNDaysISO(NET_WORTH_HISTORY_DAYS, todayInTimeZone());
  const [accounts, transactions, portfolio, { debts }] = await Promise.all([
    getActiveAccounts(),
    getAllTransactions(),
    getOverviewPortfolio(todayISO),
    getDebtsData(),
  ]);

  const accountTotals = netWorthDailyTotals(accounts, transactions, days);
  const portfolioByDate = new Map(portfolio.history.map((point) => [point.date, point.valueEurCents]));
  const portfolioTotals = days.map((day) => portfolioByDate.get(day) ?? 0);
  const debtTotals = days.map((day) => netDebtCentsAt(debts, day));
  const dailyTotals = days.map((_, index) => accountTotals[index] + portfolioTotals[index] + debtTotals[index]);
  const totalCents = dailyTotals.at(-1) ?? 0;

  return {
    totalCents,
    changePercent: percentChange(dailyTotals[0] ?? 0, totalCents),
    sparkline: dailyTotals,
    breakdown: {
      accountsCents: accountTotals.at(-1) ?? 0,
      portfolioCents: portfolioTotals.at(-1) ?? 0,
      debtsCents: debtTotals.at(-1) ?? 0,
    },
  };
}

/** The Overview portfolio card: value, change against the previous close, 30-day sparkline. */
export async function getPortfolioSummary(): Promise<PortfolioSummary> {
  await connection();
  const { totals, history, priceNote } = await getOverviewPortfolio(toLocalISODate(todayInTimeZone()));
  return {
    valueCents: totals.valueEurCents,
    changePercent: percentChange(totals.valueEurCents - totals.dayChangeEurCents, totals.valueEurCents),
    sparkline: history.map((point) => point.valueEurCents),
    priceNote,
  };
}

/**
 * Recurring payments due within the next week, or already overdue
 * (however long ago) — overdue items must stay visible until the owner acts
 * on them (§6 of the plan), not just within a fixed lookahead window.
 * Debts I owe join them on the same rule (F6 A6); debts owed to me don't.
 */
export async function getUpcomingPayments(): Promise<UpcomingPayment[]> {
  await connection();
  const today = toLocalISODate(todayInTimeZone());
  const horizon = toLocalISODate(addDays(todayInTimeZone(), UPCOMING_PAYMENTS_HORIZON_DAYS));
  const [payments, debts] = await Promise.all([getRecurringPayments(), getDebtReminders(today)]);

  const recurring = payments
    .filter((payment) => payment.active && payment.next_due <= horizon)
    .map((payment) => ({ id: payment.id, label: payment.name, amountCents: payment.amount_cents, due: payment.next_due }));
  const owed = debts.map((debt) => ({ id: debt.id, label: debt.label, amountCents: debt.amountCents, due: debt.dueDate }));

  return [...recurring, ...owed]
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))
    .map(({ due, ...item }) => ({ ...item, dueInDays: daysBetweenISO(today, due) }));
}

/** This month's expense-category breakdown, for the dashboard's donut chart. */
export async function getMonthlyCategoryBreakdown() {
  await connection();
  const month = startOfMonthISO(todayInTimeZone());
  const [transactions, categories] = await Promise.all([getTransactionsForMonth(month), getCategories()]);
  return categoryBreakdown(transactions, categories);
}

/** The dashboard's three history charts: income/expense by month, top-category trend, and a 30-day balance curve. */
export async function getFinanceHistory(): Promise<{
  incomeExpenseByMonth: IncomeExpensePoint[];
  categoryTrend: { data: CategoryTrendPoint[]; series: CategoryTrendSeries[] };
  balanceHistory: BalancePoint[];
}> {
  await connection();
  const months = lastNMonthsISO(CHART_HISTORY_MONTHS, startOfMonthISO(todayInTimeZone()));

  const [categories, accounts, allTransactions, transactionsByMonth] = await Promise.all([
    getCategories(),
    getActiveAccounts(),
    getAllTransactions(),
    Promise.all(months.map((month) => getTransactionsForMonth(month))),
  ]);

  const incomeExpenseByMonth = months.map((month, index) => {
    const { incomeCents, expenseCents } = monthlySummary(transactionsByMonth[index], excludedCategoryIds(categories));
    return { month, incomeCents, expenseCents };
  });

  const breakdownByMonth = transactionsByMonth.map((transactions) => categoryBreakdown(transactions, categories));

  const totalByCategory = new Map<string, number>();
  for (const breakdown of breakdownByMonth) {
    for (const entry of breakdown) {
      if (!entry.categoryId) continue;
      totalByCategory.set(entry.categoryId, (totalByCategory.get(entry.categoryId) ?? 0) + entry.amountCents);
    }
  }

  const topCategoryIds = [...totalByCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_TREND_CATEGORIES)
    .map(([categoryId]) => categoryId);

  const series: CategoryTrendSeries[] = topCategoryIds.map((categoryId) => {
    const category = categories.find((c) => c.id === categoryId);
    return { key: categoryId, name: category?.name ?? "Bez kategórie", color: category?.color ?? "#94a3b8" };
  });

  const categoryTrendData: CategoryTrendPoint[] = months.map((month, index) => {
    const point: CategoryTrendPoint = { month };
    for (const categoryId of topCategoryIds) {
      point[categoryId] = breakdownByMonth[index].find((entry) => entry.categoryId === categoryId)?.amountCents ?? 0;
    }
    return point;
  });

  const balanceDays = lastNDaysISO(BALANCE_CHART_DAYS, todayInTimeZone());
  const balanceHistory = netWorthDailyTotals(accounts, allTransactions, balanceDays).map((balanceCents, index) => ({
    date: balanceDays[index],
    balanceCents,
  }));

  return { incomeExpenseByMonth, categoryTrend: { data: categoryTrendData, series }, balanceHistory };
}
