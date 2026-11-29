import { connection } from "next/server";
import { Suspense } from "react";

import { PlanPageContent } from "@/components/finance/plan/PlanPageContent";
import { SectionHeader, Skeleton } from "@/components/glass";
import { startOfMonthISO, todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { getActiveAccounts } from "@/lib/finance/accounts/queries";
import { getInvestmentsData } from "@/lib/finance/investments/queries";
import { getPlanData } from "@/lib/finance/plan/queries";
import { getSavingsGoals } from "@/lib/finance/savings/queries";

type PlanPageProps = { searchParams: Promise<{ mesiac?: string }> };

async function PlanSection({ searchParams }: PlanPageProps) {
  // "Today" needs a request (Cache Components) — same reason as lib/finance/queries.ts.
  await connection();
  const today = todayInTimeZone();
  const currentMonthISO = startOfMonthISO(today);
  const { mesiac } = await searchParams;
  // ?mesiac=2026-10 — only past or current months; anything else shows this month.
  const requested = mesiac && /^\d{4}-\d{2}$/.test(mesiac) ? `${mesiac}-01` : currentMonthISO;
  const monthISO = requested <= currentMonthISO ? requested : currentMonthISO;
  const todayISO = toLocalISODate(today);

  const [data, investments, savingsGoals, accounts] = await Promise.all([
    getPlanData(monthISO),
    getInvestmentsData(todayISO),
    getSavingsGoals(),
    getActiveAccounts(),
  ]);
  const accountOptions = accounts.map((account) => ({ id: account.id, name: account.name, type: account.type }));

  return (
    <PlanPageContent
      data={data}
      monthISO={monthISO}
      currentMonthISO={currentMonthISO}
      assets={investments.assets}
      savingsGoals={savingsGoals}
      investmentAccounts={accountOptions}
      savingsAccounts={accountOptions}
      todayISO={todayISO}
    />
  );
}

export default function PlanPage(props: PlanPageProps) {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Plán" description="Koľko mesačne odkladáš, kam to ide a či to tento mesiac sedí." />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <PlanSection {...props} />
      </Suspense>
    </div>
  );
}
