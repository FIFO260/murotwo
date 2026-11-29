"use client";

import { Controller } from "react-hook-form";
import { useState, type ReactNode } from "react";

import {
  GlassButton,
  GlassCheckbox,
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { HabitFrequencyPicker } from "@/components/habits/HabitFrequencyPicker";
import { useFormDialog } from "@/lib/hooks/useFormDialog";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { createHabit, deleteHabit, setHabitArchived, updateHabit } from "@/lib/habits/actions";
import { HABIT_ICON_NAMES, HABIT_ICON_LABELS_SK, resolveHabitIcon } from "@/lib/habits/icons";
import { createHabitSchema, type CreateHabitInput } from "@/lib/habits/schemas";
import type { Habit } from "@/types/habits";
import type { Goal } from "@/types/goals";
import { cn } from "@/lib/utils";

export function HabitFormDialog({
  trigger,
  habit,
  goals,
}: {
  trigger: ReactNode;
  habit?: Habit;
  goals: Goal[];
}) {
  const isEdit = Boolean(habit);
  // Same two-click guard as TaskFormSheet: deleting drops the habit's whole
  // log history with no undo (F4 critique P1). Blur or reopening disarms it.
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<CreateHabitInput>({
    schema: createHabitSchema,
    defaultValues: habit
      ? {
          name: habit.name,
          icon: habit.icon,
          color: habit.color,
          frequencyType: habit.frequency.type,
          timesPerWeek: habit.frequency.type === "times_per_week" ? habit.frequency.timesPerWeek : undefined,
          weekdays: habit.frequency.type === "specific_weekdays" ? habit.frequency.weekdays : undefined,
          targetCount: habit.targetCount ?? undefined,
          targetUnit: habit.targetUnit ?? undefined,
          goalId: habit.goalId ?? undefined,
        }
      : { color: "#7c5cff", icon: "Repeat", frequencyType: "daily" },
    action: habit ? (input) => updateHabit({ ...input, id: habit.id }) : createHabit,
  });

  const { run: runArchive } = useServerAction(setHabitArchived, { onSuccess: () => setOpen(false) });
  const { run: runDelete } = useServerAction(deleteHabit, { onSuccess: () => setOpen(false) });

  const hasTarget = form.watch("targetCount") !== undefined;

  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        setConfirmingDelete(false);
        setOpen(next);
      }}
    >
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {isEdit ? "Upraviť návyk" : "Nový návyk"}
        </GlassDialogTitle>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="habit-name" className="text-sm text-text-secondary">
              Názov
            </label>
            <GlassInput id="habit-name" {...form.register("name")} />
            {form.formState.errors.name && (
              <p className="text-sm text-negative">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="flex gap-4">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="habit-icon" className="text-sm text-text-secondary">
                Ikona
              </label>
              <Controller
                control={form.control}
                name="icon"
                render={({ field }) => {
                  const Icon = resolveHabitIcon(field.value);
                  return (
                    <GlassSelect value={field.value} onValueChange={field.onChange}>
                      <GlassSelectTrigger id="habit-icon">
                        <Icon className="size-4" />
                        <GlassSelectValue />
                      </GlassSelectTrigger>
                      <GlassSelectContent>
                        {HABIT_ICON_NAMES.map((name) => {
                          const OptionIcon = resolveHabitIcon(name);
                          return (
                            <GlassSelectItem key={name} value={name}>
                              <span className="flex items-center gap-2">
                                <OptionIcon className="size-4" />
                                {HABIT_ICON_LABELS_SK[name] ?? name}
                              </span>
                            </GlassSelectItem>
                          );
                        })}
                      </GlassSelectContent>
                    </GlassSelect>
                  );
                }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="habit-color" className="text-sm text-text-secondary">
                Farba
              </label>
              <input
                id="habit-color"
                type="color"
                className="h-10 w-14 cursor-pointer rounded-glass-sm border border-white/10 bg-transparent"
                {...form.register("color")}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <p className="text-sm text-text-secondary">Frekvencia</p>
            <HabitFrequencyPicker form={form} />
            {(form.formState.errors.timesPerWeek || form.formState.errors.weekdays) && (
              <p className="text-sm text-negative">
                {form.formState.errors.timesPerWeek?.message ?? form.formState.errors.weekdays?.message}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="habit-has-target" className="flex items-center gap-2.5 text-sm text-text-secondary">
              <GlassCheckbox
                id="habit-has-target"
                checked={hasTarget}
                onCheckedChange={(checked) => {
                  if (checked === true) {
                    form.setValue("targetCount", 1, { shouldDirty: true });
                  } else {
                    form.setValue("targetCount", undefined);
                    form.setValue("targetUnit", undefined);
                  }
                }}
              />
              Denný číselný cieľ (napr. 8 pohárov vody)
            </label>
            {hasTarget && (
              <div className="flex gap-2">
                <label className="flex flex-col gap-1 text-sm text-text-secondary">
                  <span className="sr-only">Cieľové množstvo</span>
                  <GlassInput type="number" min={1} className="w-20" {...form.register("targetCount")} />
                </label>
                <label className="flex flex-1 flex-col gap-1 text-sm text-text-secondary">
                  <span className="sr-only">Jednotka</span>
                  <GlassInput placeholder="jednotka (napr. pohárov)" {...form.register("targetUnit")} />
                </label>
              </div>
            )}
          </div>

          {goals.length > 0 && (
            <div className="flex flex-col gap-1">
              <label htmlFor="habit-goal" className="text-sm text-text-secondary">
                Prepojený cieľ
              </label>
              <Controller
                control={form.control}
                name="goalId"
                render={({ field }) => (
                  <GlassSelect value={field.value ?? "none"} onValueChange={(value) => field.onChange(value === "none" ? undefined : value)}>
                    <GlassSelectTrigger id="habit-goal">
                      <GlassSelectValue placeholder="Žiadny" />
                    </GlassSelectTrigger>
                    <GlassSelectContent>
                      <GlassSelectItem value="none">Žiadny</GlassSelectItem>
                      {goals.map((goal) => (
                        <GlassSelectItem key={goal.id} value={goal.id}>
                          {goal.name}
                        </GlassSelectItem>
                      ))}
                    </GlassSelectContent>
                  </GlassSelect>
                )}
              />
            </div>
          )}

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <div className="flex items-center justify-between gap-2">
            {isEdit ? (
              <div className="flex gap-2">
                <GlassButton
                  type="button"
                  variant="ghost"
                  onClick={() => runArchive({ id: habit!.id, archived: !habit!.archived })}
                >
                  {habit!.archived ? "Obnoviť" : "Archivovať"}
                </GlassButton>
                <GlassButton
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    if (confirmingDelete) runDelete({ id: habit!.id });
                    else setConfirmingDelete(true);
                  }}
                  onBlur={() => setConfirmingDelete(false)}
                  className={cn("text-negative", confirmingDelete && "font-semibold")}
                >
                  {confirmingDelete ? "Naozaj zmazať?" : "Zmazať"}
                </GlassButton>
              </div>
            ) : (
              <span />
            )}
            <GlassButton type="submit" variant="primary" disabled={isPending}>
              {isPending ? "Ukladám…" : isEdit ? "Uložiť" : "Vytvoriť návyk"}
            </GlassButton>
          </div>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
