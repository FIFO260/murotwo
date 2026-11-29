import Link from "next/link";
import { Target } from "lucide-react";

import { EmptyState, GlassCard, ProgressBar, SectionHeader } from "@/components/glass";
import { formatIsoDate } from "@/lib/format";
import type { GoalProgress } from "@/types/overview";

export function GoalsCard({ goals }: { goals: GoalProgress[] }) {
  return (
    <GlassCard className="flex flex-col gap-4">
      <SectionHeader level="card" title="Ciele" />
      {goals.length === 0 ? (
        <EmptyState icon={Target} title="Žiadne aktívne ciele" />
      ) : (
        goals.map((goal) => (
          // Each row opens /ciele — the card was a dead end before (F4 critique).
          <Link
            key={goal.id}
            href="/ciele"
            className="-mx-2 flex flex-col gap-1.5 rounded-glass-sm px-2 py-1 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-text-secondary">
                {goal.label}
                {goal.targetDate && (
                  <span className="text-xs text-text-muted"> · do {formatIsoDate(goal.targetDate)}</span>
                )}
              </span>
              <span className="shrink-0 whitespace-nowrap tabular-nums text-text-muted">{goal.percent} %</span>
            </div>
            <ProgressBar value={goal.percent} label={`${goal.label}: ${goal.percent} %`} />
          </Link>
        ))
      )}
    </GlassCard>
  );
}
