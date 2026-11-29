"use client";

import { Plus, Repeat } from "lucide-react";
import { useRef, useState } from "react";

import { EmptyState, GlassButton } from "@/components/glass";
import { HabitDetailSheet } from "@/components/habits/HabitDetailSheet";
import { HabitFormDialog } from "@/components/habits/HabitFormDialog";
import { HabitsList } from "@/components/habits/HabitsList";
import { HabitsQueryProvider } from "@/components/habits/HabitsQueryProvider";
import { useRegisterCreateAction } from "@/components/layout/CreateActionProvider";
import { setHabitLog } from "@/lib/habits/actions";
import { useHabitsQuery, useSetHabitLog } from "@/lib/habits/useHabitsQuery";
import { toLocalISODate, todayInTimeZone } from "@/lib/dates";
import { useServerAction } from "@/lib/hooks/useServerAction";
import type { HabitWithLogs } from "@/types/habits";
import type { Goal } from "@/types/goals";

function HabitsPageContentInner({ initialHabits, goals }: { initialHabits: HabitWithLogs[]; goals: Goal[] }) {
  const todayISO = toLocalISODate(todayInTimeZone());
  const { data: habits } = useHabitsQuery(initialHabits);
  const { mutate: mutateSetHabitLog } = useSetHabitLog();
  const { run: runSetHabitLog } = useServerAction(setHabitLog, { successMessage: "Návyk zaznačený." });
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);

  const activeHabits = habits.filter((habit) => !habit.archived);
  const todayCounts = Object.fromEntries(
    activeHabits.map((habit) => [habit.id, habit.logs.find((log) => log.date === todayISO)?.count ?? 0]),
  );

  function changeToday(habitId: string, count: number) {
    mutateSetHabitLog({ habitId, date: todayISO, count });
  }

  function addBackfillLog(habitId: string, date: string, count: number) {
    // Not "today" — skip the optimistic cache mutation (no visible cell to
    // flicker on the current list/card anyway) and rely on revalidatePath.
    runSetHabitLog({ habitId, date, count });
  }

  const selectedHabit = activeHabits.find((habit) => habit.id === selectedHabitId) ?? null;
  // The page's "+" (Fab / header) opens the same form as this page's own button.
  const newHabitRef = useRef<HTMLButtonElement>(null);
  useRegisterCreateAction("Nový návyk", () => newHabitRef.current?.click());

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <HabitFormDialog
          goals={goals}
          trigger={
            <GlassButton ref={newHabitRef} type="button">
              <Plus className="size-4" aria-hidden />
              Nový návyk
            </GlassButton>
          }
        />
      </div>

      {activeHabits.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="Zatiaľ žiadne návyky"
          description="Pridaj prvý — napríklad 8 pohárov vody denne alebo beh 3× týždenne."
        />
      ) : (
        <HabitsList
          habits={activeHabits}
          todayCounts={todayCounts}
          onChangeToday={changeToday}
          onOpen={setSelectedHabitId}
        />
      )}

      {selectedHabit && (
        <HabitDetailSheet
          habit={selectedHabit}
          logs={selectedHabit.logs}
          goals={goals}
          onAddBackfillLog={(date, count) => addBackfillLog(selectedHabit.id, date, count)}
          open={selectedHabitId !== null}
          onOpenChange={(open) => !open && setSelectedHabitId(null)}
        />
      )}
    </div>
  );
}

export function HabitsPageContent(props: { initialHabits: HabitWithLogs[]; goals: Goal[] }) {
  return (
    <HabitsQueryProvider>
      <HabitsPageContentInner {...props} />
    </HabitsQueryProvider>
  );
}
