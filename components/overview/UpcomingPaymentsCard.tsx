import { EmptyState, GlassCard, SectionHeader } from "@/components/glass";
import { formatEurCents } from "@/lib/money";
import { CreditCard } from "lucide-react";
import type { UpcomingPayment } from "@/types/overview";

export function UpcomingPaymentsCard({ payments }: { payments: UpcomingPayment[] }) {
  return (
    <GlassCard className="flex flex-col gap-3">
      <SectionHeader level="card" title="Nadchádzajúce platby" />
      {payments.length === 0 ? (
        <EmptyState icon={CreditCard} title="Žiadne nadchádzajúce platby" />
      ) : (
        <ul className="flex flex-col gap-2">
          {payments.map((payment) => (
            <li key={payment.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate text-text-secondary">{payment.label}</span>
              <span className="shrink-0 text-right tabular-nums">
                <span className="text-text-primary">{formatEurCents(payment.amountCents)}</span>
                <span className={payment.dueInDays < 0 ? "ml-2 text-negative" : "ml-2 text-text-muted"}>
                  {payment.dueInDays < 0
                    ? `${Math.abs(payment.dueInDays)} d po splatnosti`
                    : payment.dueInDays === 0
                      ? "dnes"
                      : `o ${payment.dueInDays} d`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
}
