import { connection } from "next/server";
import { Suspense } from "react";

import { NewTransactionButton } from "@/components/finance/quick-entry/NewTransactionButton";
import { TransactionsControls } from "@/components/finance/TransactionsControls";
import { TransactionsList } from "@/components/finance/TransactionsList";
import { TransferForm } from "@/components/finance/TransferForm";
import { GlassButton, SectionHeader, Skeleton } from "@/components/glass";
import { startOfMonthISO, todayInTimeZone } from "@/lib/dates";
import { getAccounts, type Account } from "@/lib/finance/accounts/queries";
import { getCategories, type Category } from "@/lib/finance/categories/queries";
import { getTransactionsForMonth } from "@/lib/finance/transactions/queries";

type TransactionsPageProps = {
  searchParams: Promise<{ month?: string; accountId?: string; categoryId?: string }>;
};

function TransactionsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}

async function TransactionsSection({
  month,
  accountId,
  categoryId,
  accounts,
  categories,
}: {
  month: string;
  accountId?: string;
  categoryId?: string;
  accounts: Account[];
  categories: Category[];
}) {
  const transactions = await getTransactionsForMonth(month, { accountId, categoryId });
  return <TransactionsList transactions={transactions} accounts={accounts} categories={categories} />;
}

/**
 * Everything that needs the request (searchParams, "today", data) lives in
 * here, under <Suspense> — with connection() at page level the whole route
 * blocked before the shell could prerender (F6 A10).
 */
async function TransactionsContent({ searchParams }: TransactionsPageProps) {
  // Awaiting searchParams alone isn't sufficient to clear the Date.now()
  // Cache Components check before the todayInTimeZone() fallback below —
  // only connection() reliably does (see lib/finance/queries.ts).
  await connection();
  const params = await searchParams;
  const month = params.month ?? startOfMonthISO(todayInTimeZone());

  const [accounts, categories] = await Promise.all([getAccounts(), getCategories()]);

  return (
    <>
      <SectionHeader
        title="Transakcie"
        action={
          <div className="flex gap-2">
            <TransferForm accounts={accounts} trigger={<GlassButton variant="backdrop">Prevod</GlassButton>} />
            <NewTransactionButton />
          </div>
        }
      />
      <TransactionsControls month={month} accounts={accounts} categories={categories} />
      <Suspense fallback={<TransactionsSkeleton />}>
        <TransactionsSection
          month={month}
          accountId={params.accountId}
          categoryId={params.categoryId}
          accounts={accounts}
          categories={categories}
        />
      </Suspense>
    </>
  );
}

export default function TransactionsPage(props: TransactionsPageProps) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense
        fallback={
          <>
            <SectionHeader title="Transakcie" />
            <TransactionsSkeleton />
          </>
        }
      >
        <TransactionsContent {...props} />
      </Suspense>
    </div>
  );
}
