"use client";

import { Flame } from "lucide-react";

import { GlassCard } from "@/components/glass";
import { HabitCheckInControl } from "@/components/habits/HabitCheckInControl";
import { HabitIcon } from "@/components/habits/HabitIcon";
import { PulseOnChange } from "@/components/habits/PulseOnChange";
import { describeFrequencySk, effectiveDailyTarget, isDaySatisfied, isScheduledDay } from "@/lib/habits/calc/frequency";
import { currentStreak } from "@/lib/habits/calc/streak";
import { formatStreakSk } from "@/lib/habits/format";
import { toLocalISODate, todayInTimeZone } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { HabitWithLogs } from "@/types/habits";

export function HabitCard({
  habit,
  todayCount,
  onChangeToday,
  onOpen,
}: {
  habit: HabitWithLogs;
  todayCount: number;
  onChangeToday: (count: number) => void;
  onOpen: () => void;
}) {
  const todayISO = toLocalISODate(todayInTimeZone());
  // habit.logs already reflects today's latest count — the parent
  // (HabitsPageContent) keeps logs as the single source of truth and
  // passes todayCount through only for the check-in control itself.
  const streak = currentStreak(habit.frequency, habit.targetCount, habit.logs, todayISO);
  const scheduledToday = isScheduledDay(habit.frequency, todayISO);
  const doneToday = isDaySatisfied(effectiveDailyTarget(habit.targetCount), { date: todayISO, count: todayCount });

  return (
    // flex-wrap + a 12rem basis on the name: on a phone, a counter with its
    // unit ("3/8 pohárov") drops to its own line, right-aligned, instead of
    // squeezing the name down to a couple of letters.
    <GlassCard className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 basis-48 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-glass-sm"
      >
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-glass-sm border"
          style={{ borderColor: `${habit.color}59`, color: habit.color }}
        >
          <HabitIcon name={habit.icon} className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium text-text-primary">{habit.name}</span>
          {/* Streak lives in the meta line (not its own column) so a long
              name keeps the row's width on a phone, and it carries its unit
              — "4" alone meant nothing to a screen reader or a weekly habit. */}
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-text-muted">
            <span className="truncate">{describeFrequencySk(habit.frequency)}</span>
            <span aria-hidden>·</span>
            <PulseOnChange
              value={streak}
              className={cn("shrink-0 gap-1 whitespace-nowrap tabular-nums", doneToday && "text-positive")}
            >
              <Flame className="size-3.5" aria-hidden />
              <span>
                <span className="sr-only">Streak </span>
                {formatStreakSk(streak, habit.frequency)}
              </span>
            </PulseOnChange>
          </span>
        </span>
      </button>

      {scheduledToday ? (
        <div className="ml-auto">
          <HabitCheckInControl
            label={habit.name}
            targetCount={habit.targetCount}
            targetUnit={habit.targetUnit}
            count={todayCount}
            variant="full"
            onChange={onChangeToday}
          />
        </div>
      ) : (
        <span className="ml-auto text-xs text-text-disabled">Dnes voľno</span>
      )}
    </GlassCard>
  );
}
