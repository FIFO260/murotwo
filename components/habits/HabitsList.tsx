"use client";

import { HabitCard } from "@/components/habits/HabitCard";
import type { HabitWithLogs } from "@/types/habits";

export function HabitsList({
  habits,
  todayCounts,
  onChangeToday,
  onOpen,
}: {
  habits: HabitWithLogs[];
  todayCounts: Record<string, number>;
  onChangeToday: (habitId: string, count: number) => void;
  onOpen: (habitId: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {habits.map((habit) => (
        <li key={habit.id}>
          <HabitCard
            habit={habit}
            todayCount={todayCounts[habit.id] ?? 0}
            onChangeToday={(count) => onChangeToday(habit.id, count)}
            onOpen={() => onOpen(habit.id)}
          />
        </li>
      ))}
    </ul>
  );
}
