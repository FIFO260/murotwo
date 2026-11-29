import type { HabitFrequency } from "@/lib/habits/calc/frequency";

/** Slovak plural pick: 1 → one, 2–4 → few, everything else (0, 5+) → many. */
function pluralSk(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

/** `times_per_week` streaks count ISO weeks; the day-unit frequencies count days — see lib/habits/calc/streak.ts. */
export function streakCountsWeeks(frequency: HabitFrequency): boolean {
  return frequency.type === "times_per_week";
}

/** Unit as a column/tile label, e.g. "Aktuálny streak (dní)". */
export function streakUnitLabelSk(frequency: HabitFrequency): string {
  return streakCountsWeeks(frequency) ? "týždňov" : "dní";
}

/** Inline streak, e.g. "1 deň", "3 dni", "5 dní", "2 týždne". */
export function formatStreakSk(streak: number, frequency: HabitFrequency): string {
  return streakCountsWeeks(frequency)
    ? `${streak} ${pluralSk(streak, "týždeň", "týždne", "týždňov")}`
    : `${streak} ${pluralSk(streak, "deň", "dni", "dní")}`;
}

/** Counter progress with its unit, e.g. "3/8 pohárov" — the unit is whatever the owner typed, no inflection attempted. */
export function formatHabitCount(count: number, targetCount: number, targetUnit: string | null): string {
  return targetUnit ? `${count}/${targetCount} ${targetUnit}` : `${count}/${targetCount}`;
}
