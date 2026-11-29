"use client";

import { Flame, Repeat } from "lucide-react";
import { useState } from "react";

import { EmptyState, GlassCard, SectionHeader } from "@/components/glass";
import { HabitCheckInControl } from "@/components/habits/HabitCheckInControl";
import { PulseOnChange } from "@/components/habits/PulseOnChange";
import { setHabitLog } from "@/lib/habits/actions";
import { formatStreakSk } from "@/lib/habits/format";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { toLocalISODate, todayInTimeZone } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { HabitToday } from "@/types/overview";

/**
 * A plain Server Action, not /navyky's TanStack Query cache (this card
 * works off the lighter `HabitToday[]` Overview shape) — but the count is
 * held locally and updated before the round trip. Without that, every
 * "+" sent `todayCount + 1` from the stale server prop, so three quick
 * taps logged +1, not +3, and nothing moved until revalidation (F4
 * critique P2). Each tap still sends an absolute value, per setHabitLog's
 * contract; a fresh `habits` prop (revalidatePath) re-seeds the counts.
 */
export function HabitsTodayCard({ habits }: { habits: HabitToday[] }) {
  const todayISO = toLocalISODate(todayInTimeZone());
  const { run: runSetHabitLog } = useServerAction(setHabitLog);
  const [seed, setSeed] = useState(habits);
  const [counts, setCounts] = useState(() => countsOf(habits));
  if (seed !== habits) {
    setSeed(habits);
    setCounts(countsOf(habits));
  }

  function change(habitId: string, count: number) {
    setCounts((current) => ({ ...current, [habitId]: count }));
    runSetHabitLog({ habitId, date: todayISO, count });
  }

  return (
    <GlassCard className="flex flex-col gap-3">
      <SectionHeader level="card" title="Návyky dnes" />
      {habits.length === 0 ? (
        <EmptyState icon={Repeat} title="Dnes žiadne návyky" />
      ) : (
        <ul className="flex flex-col gap-1">
          {habits.map((habit) => {
            const count = counts[habit.id] ?? habit.todayCount;
            const done = count >= (habit.targetCount ?? 1);
            return (
              // Name first, control on the right — same order as /navyky's HabitCard.
              <li key={habit.id} className="flex min-h-10 items-center gap-2.5">
                <span className="min-w-0 flex-1 truncate text-sm text-text-secondary">{habit.label}</span>
                <PulseOnChange
                  value={habit.streak}
                  className={cn("shrink-0 gap-1 whitespace-nowrap text-xs tabular-nums", done ? "text-positive" : "text-text-muted")}
                >
                  <Flame className="size-3.5" aria-hidden />
                  <span className="sr-only">Streak </span>
                  {formatStreakSk(habit.streak, habit.frequency)}
                </PulseOnChange>
                <HabitCheckInControl
                  label={habit.label}
                  targetCount={habit.targetCount}
                  targetUnit={habit.targetUnit}
                  count={count}
                  variant="compact"
                  onChange={(next) => change(habit.id, next)}
                />
              </li>
            );
          })}
        </ul>
      )}
    </GlassCard>
  );
}

function countsOf(habits: HabitToday[]): Record<string, number> {
  return Object.fromEntries(habits.map((habit) => [habit.id, habit.todayCount]));
}
