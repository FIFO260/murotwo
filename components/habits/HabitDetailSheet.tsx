"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";

import {
  GlassBadge,
  GlassButton,
  GlassSegmented,
  GlassSegmentedItem,
  GlassSheet,
  GlassSheetContent,
  GlassSheetTitle,
  StatTile,
} from "@/components/glass";
import { HabitBackfillDialog } from "@/components/habits/HabitBackfillDialog";
import { HabitFormDialog } from "@/components/habits/HabitFormDialog";
import { HabitYearHeatmap } from "@/components/habits/HabitYearHeatmap";
import { toLocalISODate, todayInTimeZone } from "@/lib/dates";
import { adherencePercent, adherenceWindowStartISO } from "@/lib/habits/calc/adherence";
import { describeFrequencySk, effectiveDailyTarget, habitStartDateISO } from "@/lib/habits/calc/frequency";
import { buildYearHeatmap } from "@/lib/habits/calc/heatmap";
import { currentStreak, longestStreak } from "@/lib/habits/calc/streak";
import { streakCountsWeeks, streakUnitLabelSk } from "@/lib/habits/format";
import { HabitIcon } from "@/components/habits/HabitIcon";
import type { HabitLog } from "@/lib/habits/calc/frequency";
import type { HabitWithLogs } from "@/types/habits";
import type { Goal } from "@/types/goals";

export function HabitDetailSheet({
  habit,
  logs,
  goals,
  onAddBackfillLog,
  open,
  onOpenChange,
}: {
  habit: HabitWithLogs;
  logs: HabitLog[];
  goals: Goal[];
  onAddBackfillLog: (date: string, count: number) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [windowDays, setWindowDays] = useState<"7" | "30" | "90">("30");
  const todayISO = toLocalISODate(todayInTimeZone());
  const target = effectiveDailyTarget(habit.targetCount);
  const habitStart = habitStartDateISO(habit.createdAt, logs);

  const windowStart = adherenceWindowStartISO(habitStart, todayISO, Number(windowDays));
  const adherence = adherencePercent(habit.frequency, habit.targetCount, logs, windowStart, todayISO);
  const streak = currentStreak(habit.frequency, habit.targetCount, logs, todayISO);
  const longest = longestStreak(habit.frequency, habit.targetCount, logs, habit.createdAt, todayISO);
  const unitLabel = streakUnitLabelSk(habit.frequency);
  const heatmapDays = buildYearHeatmap(habit.frequency, habit.targetCount, logs, habit.createdAt, todayISO);

  return (
    <GlassSheet open={open} onOpenChange={onOpenChange}>
      <GlassSheetContent side="responsive" className="flex flex-col gap-5 overflow-y-auto">
        {/* pr-10 keeps the edit button clear of the sheet close button (top-right). */}
        <div className="flex items-center gap-3 pr-10">
          <span
            className="flex size-11 shrink-0 items-center justify-center rounded-glass-sm border"
            style={{ borderColor: `${habit.color}59`, color: habit.color }}
          >
            <HabitIcon name={habit.icon} className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col">
            <GlassSheetTitle className="truncate text-base font-semibold text-text-primary">
              {habit.name}
            </GlassSheetTitle>
            <span className="text-xs text-text-muted">{describeFrequencySk(habit.frequency)}</span>
          </div>
          {habit.goalId && <GlassBadge>Prepojené s cieľom</GlassBadge>}
          <HabitFormDialog
            habit={habit}
            goals={goals}
            trigger={
              <GlassButton type="button" variant="ghost" className="ml-auto">
                <Pencil className="size-4" aria-hidden />
                <span className="sr-only">Upraviť návyk</span>
              </GlassButton>
            }
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <StatTile label={`Aktuálny streak (${unitLabel})`} value={streak} />
            <StatTile label={`Najdlhší streak (${unitLabel})`} value={longest} />
          </div>
          {/* The streak rule was invisible (F4 critique, heuristic 10): "0" next to a half-done today looked broken. */}
          <p className="text-xs text-text-muted">
            {streakCountsWeeks(habit.frequency)
              ? "Počíta sa každý týždeň so splneným cieľom. Rozbehnutý týždeň streak neprerušuje."
              : "Dnešok streak neprerušuje, započíta sa, keď ho splníš."}
          </p>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-1">
            <p className="text-sm text-text-muted">Adherencia ({windowDays} dní)</p>
            <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">{adherence} %</p>
          </div>
          <GlassSegmented
            aria-label="Obdobie adherencie"
            value={windowDays}
            onValueChange={(value) => setWindowDays(value as "7" | "30" | "90")}
          >
            {(["7", "30", "90"] as const).map((days) => (
              <GlassSegmentedItem key={days} value={days} aria-label={`${days} dní`} className="px-2.5 py-1 text-xs">
                {days}d
              </GlassSegmentedItem>
            ))}
          </GlassSegmented>
        </div>

        <div>
          <p className="mb-2 text-xs text-text-muted">Posledný rok</p>
          <HabitYearHeatmap days={heatmapDays} target={target} unit={habit.targetUnit} />
        </div>

        {/* key: a fresh dialog (date, count) per habit, never the previous habit's values. */}
        <HabitBackfillDialog
          key={habit.id}
          targetCount={habit.targetCount}
          targetUnit={habit.targetUnit}
          onSubmit={onAddBackfillLog}
        />
      </GlassSheetContent>
    </GlassSheet>
  );
}
