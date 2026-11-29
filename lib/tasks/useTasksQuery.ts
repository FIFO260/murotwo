"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { updateTaskPosition } from "@/lib/tasks/actions";
import type { Task } from "@/lib/tasks/queries";
import type { UpdateTaskPositionInput } from "@/lib/tasks/schemas";

const TASKS_QUERY_KEY = ["tasks"] as const;

/**
 * Seeds the client cache from the server-fetched task list and keeps it in
 * sync whenever a fresh `initialTasks` prop arrives (a Server Action
 * elsewhere calling `revalidatePath` re-renders the RSC tree with new
 * data) — `initialData` alone only applies on the very first mount, so
 * without this effect the board would go stale after any non-drag
 * mutation (e.g. editing a task through TaskFormSheet).
 */
export function useTasksQuery(initialTasks: Task[]) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: TASKS_QUERY_KEY,
    queryFn: () => initialTasks,
    initialData: initialTasks,
    staleTime: Infinity,
  });

  useEffect(() => {
    queryClient.setQueryData(TASKS_QUERY_KEY, initialTasks);
  }, [initialTasks, queryClient]);

  return query;
}

/**
 * Drag-and-drop move (reorder or cross-group) — the one mutation that
 * needs an optimistic update, per life-dashboard-konvencie.md's "client
 * cache only where optimistic update matters". Everything else in the
 * tasks module goes through plain Server Actions + revalidatePath.
 */
export function useUpdateTaskPosition() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateTaskPositionInput) => updateTaskPosition(input),
    onMutate: async (input: UpdateTaskPositionInput) => {
      const previous = queryClient.getQueryData<Task[]>(TASKS_QUERY_KEY);

      queryClient.setQueryData<Task[]>(TASKS_QUERY_KEY, (tasks) =>
        (tasks ?? []).map((task) => {
          if (task.id !== input.id) return task;
          return {
            ...task,
            position: input.position,
            ...(input.status !== undefined ? { status: input.status } : {}),
            ...(input.dueDate !== undefined ? { due_date: input.dueDate } : {}),
            ...(input.projectId !== undefined ? { project_id: input.projectId } : {}),
          };
        }),
      );

      return { previous };
    },
    // No onSettled refetch: there's no real network queryFn to refetch from
    // (see useTasksQuery above) — the authoritative update instead arrives
    // via the Server Action's own revalidatePath, which re-renders the RSC
    // tree with fresh initialTasks and flows back through that effect.
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(TASKS_QUERY_KEY, context.previous);
    },
  });
}
