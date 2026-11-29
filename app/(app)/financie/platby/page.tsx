import { Plus } from "lucide-react";
import { Suspense } from "react";

import { RecurringPaymentForm } from "@/components/finance/RecurringPaymentForm";
import { RecurringPaymentsList } from "@/components/finance/RecurringPaymentsList";
import { GlassButton, GlassCard, SectionHeader, Skeleton, StatTile } from "@/components/glass";
import { getAccounts } from "@/lib/finance/accounts/queries";
import { monthlyEquivalentCents } from "@/lib/finance/calc/monthly-equivalent";
import { getCategories } from "@/lib/finance/categories/queries";
import { getRecurringPayments } from "@/lib/finance/recurring/queries";

function RecurringPaymentsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}

async function RecurringPaymentsSection() {
  const [payments, accounts, categories] = await Promise.all([
    getRecurringPayments(),
    getAccounts(),
    getCategories(),
  ]);

  const monthlyTotalCents = payments
    .filter((payment) => payment.active)
    .reduce((sum, payment) => sum + monthlyEquivalentCents(payment.amount_cents, payment.rrule), 0);

  return (
    <div className="flex flex-col gap-4">
      <GlassCard>
        <StatTile label="Mesačné fixné náklady" value={Math.round(monthlyTotalCents)} format="eur" />
      </GlassCard>
      <RecurringPaymentsList payments={payments} accounts={accounts} categories={categories} />
    </div>
  );
}

/**
 * The header's "Nová platba" needs accounts and categories — loaded under
 * <Suspense> with the list, not at page level, where it blocked the whole
 * route from prerendering its shell (F6 A10).
 */
async function RecurringPaymentsContent() {
  const [accounts, categories] = await Promise.all([getAccounts(), getCategories()]);

  return (
    <>
      <SectionHeader
        title="Opakované platby"
        description="Predplatné, nájom, poistky."
        action={
          <RecurringPaymentForm
            accounts={accounts}
            categories={categories}
            trigger={
              <GlassButton variant="primary">
                <Plus className="size-4" />
                Nová platba
              </GlassButton>
            }
          />
        }
      />
      <Suspense fallback={<RecurringPaymentsSkeleton />}>
        <RecurringPaymentsSection />
      </Suspense>
    </>
  );
}

export default function RecurringPaymentsPage() {
  return (
    <div className="flex flex-col gap-6">
      <Suspense
        fallback={
          <>
            <SectionHeader title="Opakované platby" description="Predplatné, nájom, poistky." />
            <RecurringPaymentsSkeleton />
          </>
        }
      >
        <RecurringPaymentsContent />
      </Suspense>
    </div>
  );
}
