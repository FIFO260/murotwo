import type { HabitFrequency, HabitLog } from "@/lib/habits/calc/frequency";

export type Habit = {
  id: string;
  name: string;
  icon: string;
  color: string;
  frequency: HabitFrequency;
  targetCount: number | null;
  targetUnit: string | null;
  goalId: string | null;
  archived: boolean;
  /** ISO instant (timestamptz), not a plain date — see habitStartDateISO. */
  createdAt: string;
};

export type HabitWithLogs = Habit & { logs: HabitLog[] };
