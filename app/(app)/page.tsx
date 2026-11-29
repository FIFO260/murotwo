import { Suspense } from "react";

import { CalendarAutoSync } from "@/components/calendar/CalendarAutoSync";
import { InvestmentPricesAutoRefresh } from "@/components/finance/investments/InvestmentPricesAutoRefresh";
import { BentoCell, BentoGrid } from "@/components/overview/BentoGrid";
import { FinanceMonthCard } from "@/components/overview/FinanceMonthCard";
import { GoalsCard } from "@/components/overview/GoalsCard";
import { HabitsTodayCard } from "@/components/overview/HabitsTodayCard";
import { NetWorthCard } from "@/components/overview/NetWorthCard";
import { PortfolioCard } from "@/components/overview/PortfolioCard";
import { TodayTasksCard } from "@/components/overview/TodayTasksCard";
import { UpcomingEventsCard } from "@/components/overview/UpcomingEventsCard";
import { formatOverviewHint } from "@/lib/calendar/checkups/format";
import { getCheckups } from "@/lib/calendar/checkups/queries";
import { UpcomingPaymentsCard } from "@/components/overview/UpcomingPaymentsCard";
import { WeatherCard } from "@/components/overview/WeatherCard";
import { WeatherCardSkeleton } from "@/components/overview/WeatherCardSkeleton";
import { Skeleton } from "@/components/glass";
import { getFinanceMonthSummary, getNetWorth, getPortfolioSummary, getUpcomingPayments } from "@/lib/finance/queries";
import { getGoalsProgress } from "@/lib/goals/queries";
import { getHabitsToday } from "@/lib/habits/queries";
import { getTaskSummary } from "@/lib/tasks/queries";
import { getOverviewEvents } from "@/lib/calendar/queries";

// lib/supabase/server.ts#createClient() already guards the Date.now() Cache
// Components issue (connection() first) — every query below goes through
// it, so these components don't need their own guard.
async function FinanceMonthCardData() {
  const summary = await getFinanceMonthSummary();
  return <FinanceMonthCard summary={summary} />;
}

async function NetWorthCardData() {
  const netWorth = await getNetWorth();
  return <NetWorthCard netWorth={netWorth} />;
}

async function PortfolioCardData() {
  const portfolio = await getPortfolioSummary();
  return <PortfolioCard portfolio={portfolio} />;
}

async function UpcomingPaymentsCardData() {
  const payments = await getUpcomingPayments();
  return <UpcomingPaymentsCard payments={payments} />;
}

async function TodayTasksCardData() {
  const summary = await getTaskSummary();
  return <TodayTasksCard summary={summary} />;
}

async function HabitsTodayCardData() {
  const habits = await getHabitsToday();
  return <HabitsTodayCard habits={habits} />;
}

async function UpcomingEventsCardData() {
  const [{ upcoming }, checkups] = await Promise.all([getOverviewEvents(), getCheckups()]);
  // F8: no card of its own — one line here, only when a check-up needs booking.
  return <UpcomingEventsCard events={upcoming} checkupHint={formatOverviewHint(checkups)} />;
}

async function GoalsCardData() {
  const goals = await getGoalsProgress();
  return <GoalsCard goals={goals} />;
}

// Importance order, phone first (F7 block A): what's on today leads — today's tasks next to the coming events —
// then habits, weather, money, the rest. The clock card that used to lead moved into the topbar's date line
// (it repeated the date there and answered "what time is it" instead of "what now"). Swap contract per card:
// replacing a query here is the only change a module needs; the cards don't know where data comes from.
export default function HomePage() {
  return (
    <>
      {/* The page's h1 for screen readers — the cards' titles are h2 (F7 block A). */}
      <h1 className="sr-only">Prehľad</h1>
      <CalendarAutoSync />
      <InvestmentPricesAutoRefresh />
      <BentoGrid>
        <BentoCell>
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <TodayTasksCardData />
          </Suspense>
        </BentoCell>
        <BentoCell span={2}>
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <UpcomingEventsCardData />
          </Suspense>
        </BentoCell>

        <BentoCell>
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <HabitsTodayCardData />
          </Suspense>
        </BentoCell>
        <BentoCell>
          <Suspense fallback={<WeatherCardSkeleton />}>
            <WeatherCard />
          </Suspense>
        </BentoCell>
        <BentoCell>
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <NetWorthCardData />
          </Suspense>
        </BentoCell>

        <BentoCell span={2}>
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <FinanceMonthCardData />
          </Suspense>
        </BentoCell>
        <BentoCell>
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <PortfolioCardData />
          </Suspense>
        </BentoCell>

        <BentoCell span={2}>
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <GoalsCardData />
          </Suspense>
        </BentoCell>
        <BentoCell>
          <Suspense fallback={<Skeleton className="h-full w-full" />}>
            <UpcomingPaymentsCardData />
          </Suspense>
        </BentoCell>
      </BentoGrid>
    </>
  );
}
