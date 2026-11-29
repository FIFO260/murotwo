import { GlassCard, ProgressBar, SectionHeader } from "@/components/glass";
import { budgetStatus, budgetStatusTone } from "@/lib/finance/calc/budget-status";
import { formatEurCents } from "@/lib/money";
import type { FinanceMonthSummary } from "@/types/overview";

export function FinanceMonthCard({ summary }: { summary: FinanceMonthSummary }) {
  return (
    <GlassCard className="flex flex-col gap-3">
      <SectionHeader level="card" title="Financie tento mesiac" />
      <div className="flex items-baseline gap-2">
        <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">
          {formatEurCents(summary.expenseCents)}
        </p>
        <p className="text-sm text-text-muted">z {formatEurCents(summary.budgetCents)}</p>
      </div>
      <ProgressBar
        value={summary.spentPercent}
        tone={budgetStatusTone(budgetStatus(summary.spentPercent))}
        label={`Minuté z rozpočtu: ${formatEurCents(summary.expenseCents)} z ${formatEurCents(summary.budgetCents)}`}
      />
      <p className="text-sm text-text-muted">Príjem {formatEurCents(summary.incomeCents)}</p>
    </GlassCard>
  );
}
