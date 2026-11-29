"use client";

import type { UseFormReturn } from "react-hook-form";

import { GlassInput } from "@/components/glass";
import type { CreateHabitInput } from "@/lib/habits/schemas";
import { cn } from "@/lib/utils";

const FREQUENCY_OPTIONS = [
  ["daily", "Denne"],
  ["times_per_week", "X-krát za týždeň"],
  ["specific_weekdays", "Konkrétne dni"],
] as const;

const WEEKDAYS = [
  { value: 1, label: "Po" },
  { value: 2, label: "Ut" },
  { value: 3, label: "St" },
  { value: 4, label: "Št" },
  { value: 5, label: "Pi" },
  { value: 6, label: "So" },
  { value: 7, label: "Ne" },
];

/** Drives frequencyType/timesPerWeek/weekdays together — too tightly coupled for a single Controller field. */
export function HabitFrequencyPicker({ form }: { form: UseFormReturn<CreateHabitInput> }) {
  const frequencyType = form.watch("frequencyType");
  const weekdays = form.watch("weekdays") ?? [];

  function selectType(type: CreateHabitInput["frequencyType"]) {
    form.setValue("frequencyType", type, { shouldDirty: true });
    if (type !== "times_per_week") form.setValue("timesPerWeek", undefined);
    if (type !== "specific_weekdays") form.setValue("weekdays", undefined);
  }

  function toggleWeekday(day: number) {
    const next = weekdays.includes(day) ? weekdays.filter((d) => d !== day) : [...weekdays, day].sort((a, b) => a - b);
    form.setValue("weekdays", next, { shouldDirty: true });
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Frekvencia" className="flex gap-1 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1">
        {FREQUENCY_OPTIONS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={frequencyType === value}
            onClick={() => selectType(value)}
            className={cn(
              "flex-1 rounded-glass-sm px-2 py-1.5 text-xs font-medium",
              frequencyType === value
                ? "bg-[var(--glass-strong-bg)] text-accent"
                : "text-text-secondary hover:text-text-primary",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {frequencyType === "times_per_week" && (
        <label className="flex flex-col gap-1 text-sm text-text-secondary">
          Koľkokrát za týždeň
          <GlassInput type="number" min={1} max={7} {...form.register("timesPerWeek")} />
        </label>
      )}

      {frequencyType === "specific_weekdays" && (
        <div role="group" aria-label="Dni v týždni" className="flex gap-1">
          {WEEKDAYS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={weekdays.includes(value)}
              onClick={() => toggleWeekday(value)}
              className={cn(
                "flex-1 rounded-glass-sm py-1.5 text-xs font-medium",
                weekdays.includes(value)
                  ? "bg-accent text-accent-foreground"
                  : "bg-[var(--glass-subtle-bg)] text-text-secondary",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
