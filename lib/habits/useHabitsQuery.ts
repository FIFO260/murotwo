"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { setHabitLog } from "@/lib/habits/actions";
import type { SetHabitLogInput } from "@/lib/habits/schemas";
import type { HabitWithLogs } from "@/types/habits";

const HABITS_QUERY_KEY = ["habits"] as const;

/**
 * Same seed-and-resync pattern as lib/tasks/useTasksQuery.ts — `initialData`
 * only applies on first mount, so the effect keeps the cache in step with
 * a fresh `initialHabits` prop after any Server Action's `revalidatePath`
 * re-renders the RSC tree (e.g. editing a habit through HabitFormDialog).
 */
export function useHabitsQuery(initialHabits: HabitWithLogs[]) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: HABITS_QUERY_KEY,
    queryFn: () => initialHabits,
    initialData: initialHabits,
    staleTime: Infinity,
  });

  useEffect(() => {
    queryClient.setQueryData(HABITS_QUERY_KEY, initialHabits);
  }, [initialHabits, queryClient]);

  return query;
}

/**
 * Habit check-in is the one habit mutation life-dashboard-konvencie.md
 * names for TanStack Query's optimistic treatment (alongside tasks'
 * drag-and-drop) — a checkbox/stepper click should feel instant, not wait
 * on a round trip. Mirrors `setHabitLog`'s own absolute-value upsert
 * semantics locally: `count <= 0` removes the day's log entry, otherwise
 * it's set (not added) to `count`.
 */
export function useSetHabitLog() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SetHabitLogInput & { date: string }) => setHabitLog(input),
    onMutate: async (input: SetHabitLogInput & { date: string }) => {
      const previous = queryClient.getQueryData<HabitWithLogs[]>(HABITS_QUERY_KEY);

      queryClient.setQueryData<HabitWithLogs[]>(HABITS_QUERY_KEY, (habits) =>
        (habits ?? []).map((habit) => {
          if (habit.id !== input.habitId) return habit;
          const withoutDate = habit.logs.filter((log) => log.date !== input.date);
          const logs = input.count > 0 ? [...withoutDate, { date: input.date, count: input.count }] : withoutDate;
          return { ...habit, logs };
        }),
      );

      return { previous };
    },
    // No onSettled refetch — the authoritative update arrives via the
    // Server Action's own revalidatePath, same reasoning as tasks'
    // useUpdateTaskPosition.
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(HABITS_QUERY_KEY, context.previous);
    },
  });
}
