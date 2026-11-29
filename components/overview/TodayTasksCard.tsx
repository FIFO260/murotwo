"use client";

import { ListChecks } from "lucide-react";

import { EmptyState, GlassBadge, GlassCard, GlassCheckbox, SectionHeader } from "@/components/glass";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { completeTask } from "@/lib/tasks/actions";
import type { TaskSummary } from "@/types/overview";

export function TodayTasksCard({ summary }: { summary: TaskSummary }) {
  const { run: runComplete, isPending } = useServerAction(completeTask, { successMessage: "Úloha hotová." });

  return (
    <GlassCard className="flex flex-col gap-3">
      <SectionHeader level="card" title="Dnešné úlohy" />
      {summary.dueToday === 0 ? (
        <EmptyState icon={ListChecks} title="Žiadne úlohy na dnes" />
      ) : (
        <>
          <div className="flex items-baseline gap-2">
            <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">
              {summary.completedToday}/{summary.dueToday}
            </p>
            <p className="text-sm text-text-muted">hotových</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {summary.overdue > 0 && <GlassBadge tone="negative">{summary.overdue} po termíne</GlassBadge>}
          </div>
        </>
      )}
      {summary.nextTask && summary.nextTaskId && (
        <label className="flex items-center gap-2.5 text-sm text-text-secondary">
          {/* GlassCheckbox is a real radix Checkbox (role/aria-checked come
              for free, unlike HabitsTodayCard's hand-rolled F1 indicator) —
              still needs its own name, since aria-label wins over the
              label's text for the accessible name. */}
          <GlassCheckbox
            disabled={isPending}
            aria-label={`Dokončiť úlohu: ${summary.nextTask}`}
            onCheckedChange={(checked) => {
              if (checked === true) runComplete({ id: summary.nextTaskId! });
            }}
          />
          <span className="truncate">Ďalšia: {summary.nextTask}</span>
        </label>
      )}
    </GlassCard>
  );
}
