import { connection } from "next/server";
import { Suspense } from "react";

import { SavingsPageContent } from "@/components/finance/savings/SavingsPageContent";
import { SectionHeader, Skeleton } from "@/components/glass";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { getActiveAccounts } from "@/lib/finance/accounts/queries";
import { getSavingsGoals } from "@/lib/finance/savings/queries";
import { getGoalsForUser } from "@/lib/goals/queries";

async function SavingsSection() {
  // "Today" needs a request (Cache Components) — same reason as lib/finance/queries.ts.
  await connection();
  const [goals, accounts, allGoals] = await Promise.all([getSavingsGoals(), getActiveAccounts(), getGoalsForUser()]);

  return (
    <SavingsPageContent
      goals={goals}
      accounts={accounts.map((account) => ({ id: account.id, name: account.name, type: account.type }))}
      linkableGoals={allGoals
        .filter((goal) => goal.status === "active")
        .map((goal) => ({ id: goal.id, name: goal.name }))}
      todayISO={toLocalISODate(todayInTimeZone())}
    />
  );
}

export default function SavingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Sporenie" description="Sporiace ciele: koľko máš, koľko chýba a koľko odkladať mesačne." />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <SavingsSection />
      </Suspense>
    </div>
  );
}
