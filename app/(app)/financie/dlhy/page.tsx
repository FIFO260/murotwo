import { connection } from "next/server";
import { Suspense } from "react";

import { DebtsPageContent } from "@/components/finance/debts/DebtsPageContent";
import { SectionHeader, Skeleton } from "@/components/glass";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { getActiveAccounts } from "@/lib/finance/accounts/queries";
import { getDebtsData } from "@/lib/finance/debts/queries";

async function DebtsSection() {
  // "Today" needs a request (Cache Components) — same reason as lib/finance/queries.ts.
  await connection();
  const [{ debts, contacts }, accounts] = await Promise.all([getDebtsData(), getActiveAccounts()]);
  return (
    <DebtsPageContent
      debts={debts}
      contacts={contacts}
      accounts={accounts.map((account) => ({ id: account.id, name: account.name }))}
      todayISO={toLocalISODate(todayInTimeZone())}
    />
  );
}

export default function DebtsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Dlhy" description="Kto komu koľko dlží — aj čiastočné splátky." />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <DebtsSection />
      </Suspense>
    </div>
  );
}
