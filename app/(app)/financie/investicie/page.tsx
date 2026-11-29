import { connection } from "next/server";
import { Suspense } from "react";

import { InvestmentsPageContent } from "@/components/finance/investments/InvestmentsPageContent";
import { SectionHeader, Skeleton } from "@/components/glass";
import { getCurrentUser } from "@/lib/auth/dal";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { getActiveAccounts } from "@/lib/finance/accounts/queries";
import { accountBalanceCents } from "@/lib/finance/calc/balance";
import { refreshStalePrices } from "@/lib/finance/investments/prices";
import { getInvestmentsData } from "@/lib/finance/investments/queries";
import { getAllTransactions } from "@/lib/finance/transactions/queries";
import { createClient } from "@/lib/supabase/server";

async function InvestmentsSection() {
  // "Today" needs a request (Cache Components) — same reason as lib/finance/queries.ts.
  await connection();
  const todayISO = toLocalISODate(todayInTimeZone());

  // Prices first (only when a newer close can exist — calc/prices.ts), so the page shows them.
  const user = await getCurrentUser();
  if (user) await refreshStalePrices(await createClient(), user.id, todayISO);

  const [data, accounts, transactions] = await Promise.all([
    getInvestmentsData(todayISO),
    getActiveAccounts(),
    getAllTransactions(),
  ]);

  // Cash waiting at a broker: balances of the accounts held assets point at (managed ones pay from elsewhere).
  const brokerAccountIds = new Set(
    data.assets.filter((asset) => asset.kind !== "managed" && asset.accountId).map((asset) => asset.accountId!),
  );
  const brokerCash = accounts
    .filter((account) => brokerAccountIds.has(account.id))
    .map((account) => ({
      id: account.id,
      name: account.name,
      balanceCents: accountBalanceCents(
        account.opening_balance_cents,
        transactions.filter((transaction) => transaction.account_id === account.id),
      ),
    }));

  return (
    <InvestmentsPageContent
      data={data}
      accounts={accounts.map((account) => ({ id: account.id, name: account.name, type: account.type }))}
      brokerCash={brokerCash}
      todayISO={todayISO}
    />
  );
}

export default function InvestmentsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Investície" description="XTB, Trading212 a Portu na jednom mieste — hodnota, zisk a pozície." />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <InvestmentsSection />
      </Suspense>
    </div>
  );
}
