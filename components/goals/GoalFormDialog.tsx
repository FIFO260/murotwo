"use client";

import { Controller } from "react-hook-form";
import { useState, type ReactNode } from "react";

import {
  GlassButton,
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
import { GoalIcon } from "@/components/goals/GoalIcon";
import { useFormDialog } from "@/lib/hooks/useFormDialog";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { deleteGoal, createGoal, setGoalStatus, updateGoal } from "@/lib/goals/actions";
import { GOAL_AREA_LABELS_SK, GOAL_AREAS } from "@/lib/goals/areas";
import { GOAL_ICON_NAMES, GOAL_ICON_LABELS_SK, resolveGoalIcon } from "@/lib/goals/icons";
import { createGoalSchema, type CreateGoalInput } from "@/lib/goals/schemas";
import type { Goal } from "@/types/goals";
import { cn } from "@/lib/utils";

export function GoalFormDialog({ trigger, goal }: { trigger: ReactNode; goal?: Goal }) {
  const isEdit = Boolean(goal);
  // Two-click guard, same as HabitFormDialog/TaskFormSheet — deletion has no undo (F4 critique P1).
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<CreateGoalInput>({
    schema: createGoalSchema,
    defaultValues: goal
      ? {
          name: goal.name,
          description: goal.description ?? undefined,
          area: goal.area,
          deadline: goal.deadline ?? undefined,
          icon: goal.icon,
          color: goal.color,
          progressMode: goal.progressMode,
          manualProgressPercent: goal.manualProgressPercent ?? undefined,
        }
      : { color: "#7c5cff", icon: "Target", area: "personal", progressMode: "auto" },
    action: goal ? (input) => updateGoal({ ...input, id: goal.id }) : createGoal,
  });

  const { run: runSetStatus } = useServerAction(setGoalStatus, { onSuccess: () => setOpen(false) });
  const { run: runDelete } = useServerAction(deleteGoal, { onSuccess: () => setOpen(false) });

  const progressMode = form.watch("progressMode");

  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        setConfirmingDelete(false);
        setOpen(next);
      }}
    >
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent className="max-h-[85vh] overflow-y-auto">
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {isEdit ? "Upraviť cieľ" : "Nový cieľ"}
        </GlassDialogTitle>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="goal-name" className="text-sm text-text-secondary">
              Názov
            </label>
            <GlassInput id="goal-name" {...form.register("name")} />
            {form.formState.errors.name && (
              <p className="text-sm text-negative">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="goal-description" className="text-sm text-text-secondary">
              Popis
            </label>
            <textarea
              id="goal-description"
              rows={2}
              className="rounded-glass-sm border border-white/10 bg-[var(--glass-subtle-bg)] px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              {...form.register("description")}
            />
          </div>

          <div className="flex gap-4">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="goal-area" className="text-sm text-text-secondary">
                Oblasť
              </label>
              <Controller
                control={form.control}
                name="area"
                render={({ field }) => (
                  <GlassSelect value={field.value} onValueChange={field.onChange}>
                    <GlassSelectTrigger id="goal-area">
                      <GlassSelectValue />
                    </GlassSelectTrigger>
                    <GlassSelectContent>
                      {GOAL_AREAS.map((area) => (
                        <GlassSelectItem key={area} value={area}>
                          {GOAL_AREA_LABELS_SK[area]}
                        </GlassSelectItem>
                      ))}
                    </GlassSelectContent>
                  </GlassSelect>
                )}
              />
            </div>
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="goal-deadline" className="text-sm text-text-secondary">
                Termín
              </label>
              <GlassInput id="goal-deadline" type="date" {...form.register("deadline")} />
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="goal-icon" className="text-sm text-text-secondary">
                Ikona
              </label>
              <Controller
                control={form.control}
                name="icon"
                render={({ field }) => {
                  const Icon = resolveGoalIcon(field.value);
                  return (
                    <GlassSelect value={field.value} onValueChange={field.onChange}>
                      <GlassSelectTrigger id="goal-icon">
                        <Icon className="size-4" />
                        <GlassSelectValue />
                      </GlassSelectTrigger>
                      <GlassSelectContent>
                        {GOAL_ICON_NAMES.map((name) => (
                          <GlassSelectItem key={name} value={name}>
                            <span className="flex items-center gap-2">
                              <GoalIcon name={name} className="size-4" />
                              {GOAL_ICON_LABELS_SK[name] ?? name}
                            </span>
                          </GlassSelectItem>
                        ))}
                      </GlassSelectContent>
                    </GlassSelect>
                  );
                }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="goal-color" className="text-sm text-text-secondary">
                Farba
              </label>
              <input
                id="goal-color"
                type="color"
                className="h-10 w-14 cursor-pointer rounded-glass-sm border border-white/10 bg-transparent"
                {...form.register("color")}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <p className="text-sm text-text-secondary">Progres</p>
            <div role="group" aria-label="Progres" className="flex gap-1 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1">
              {(["auto", "manual"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={progressMode === mode}
                  onClick={() => form.setValue("progressMode", mode, { shouldDirty: true })}
                  className={`flex-1 rounded-glass-sm px-2 py-1.5 text-xs font-medium ${
                    progressMode === mode ? "bg-[var(--glass-strong-bg)] text-accent" : "text-text-secondary"
                  }`}
                >
                  {mode === "auto" ? "Automatický" : "Manuálny"}
                </button>
              ))}
            </div>
            {progressMode === "manual" && (
              <GlassInput
                type="number"
                min={0}
                max={100}
                placeholder="% splnené"
                className="mt-1"
                {...form.register("manualProgressPercent")}
              />
            )}
          </div>

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <div className="flex items-center justify-between gap-2">
            {isEdit ? (
              <div className="flex gap-2">
                {goal!.status !== "completed" && (
                  <GlassButton type="button" variant="ghost" onClick={() => runSetStatus({ id: goal!.id, status: "completed" })}>
                    Splnené
                  </GlassButton>
                )}
                {goal!.status !== "archived" && (
                  <GlassButton type="button" variant="ghost" onClick={() => runSetStatus({ id: goal!.id, status: "archived" })}>
                    Archivovať
                  </GlassButton>
                )}
                <GlassButton
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    if (confirmingDelete) runDelete({ id: goal!.id });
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
              {isPending ? "Ukladám…" : isEdit ? "Uložiť" : "Vytvoriť cieľ"}
            </GlassButton>
          </div>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
