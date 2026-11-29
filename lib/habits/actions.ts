"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/dal";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import {
  createHabitSchema,
  habitIdSchema,
  setHabitArchivedSchema,
  setHabitLogSchema,
  updateHabitSchema,
  type CreateHabitInput,
  type HabitIdInput,
  type SetHabitArchivedInput,
  type SetHabitLogInput,
  type UpdateHabitInput,
} from "@/lib/habits/schemas";
import type { TablesInsert, TablesUpdate } from "@/lib/types/database";

type ActionResult = { error: string | null };
type HabitInsert = TablesInsert<"habits">;
type HabitUpdate = TablesUpdate<"habits">;

function revalidateHabitPaths() {
  revalidatePath("/navyky");
  // A habit's goal_id, or just its logs (adherence feeds a linked goal's
  // auto progress), can change what a goal's detail/list shows — same
  // symmetric relationship lib/goals/actions.ts's revalidateGoalPaths has
  // toward /navyky.
  revalidatePath("/ciele");
  revalidatePath("/");
}

function frequencyColumns(
  data: Pick<CreateHabitInput, "frequencyType" | "timesPerWeek" | "weekdays">,
): Pick<HabitInsert, "frequency_type" | "frequency_times_per_week" | "frequency_weekdays"> {
  return {
    frequency_type: data.frequencyType,
    frequency_times_per_week: data.frequencyType === "times_per_week" ? (data.timesPerWeek ?? null) : null,
    frequency_weekdays: data.frequencyType === "specific_weekdays" ? (data.weekdays ?? null) : null,
  };
}

export async function createHabit(input: CreateHabitInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createHabitSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("habits").insert({
    user_id: user.id,
    name: parsed.data.name,
    icon: parsed.data.icon,
    color: parsed.data.color,
    ...frequencyColumns(parsed.data),
    target_count: parsed.data.targetCount ?? null,
    target_unit: parsed.data.targetUnit ?? null,
    goal_id: parsed.data.goalId ?? null,
  });

  if (error) return { error: "Návyk sa nepodarilo vytvoriť." };

  revalidateHabitPaths();
  return { error: null };
}

export async function updateHabit(input: UpdateHabitInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateHabitSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const update: HabitUpdate = {
    name: parsed.data.name,
    icon: parsed.data.icon,
    color: parsed.data.color,
    ...frequencyColumns(parsed.data),
    target_count: parsed.data.targetCount ?? null,
    target_unit: parsed.data.targetUnit ?? null,
    goal_id: parsed.data.goalId ?? null,
  };

  const { error } = await supabase.from("habits").update(update).eq("id", parsed.data.id);
  if (error) return { error: "Návyk sa nepodarilo upraviť." };

  revalidateHabitPaths();
  return { error: null };
}

/** Soft stop — history (logs, heatmap, streak) stays; the habit just leaves active lists/Overview/palette. */
export async function setHabitArchived(input: SetHabitArchivedInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = setHabitArchivedSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("habits").update({ archived: parsed.data.archived }).eq("id", parsed.data.id);
  if (error) return { error: "Návyk sa nepodarilo archivovať." };

  revalidateHabitPaths();
  return { error: null };
}

export async function deleteHabit(input: HabitIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = habitIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("habits").delete().eq("id", parsed.data.id);
  if (error) return { error: "Návyk sa nepodarilo zmazať." };

  revalidateHabitPaths();
  return { error: null };
}

/**
 * The one check-in/backfill/counter action (F4 plan §6). Always receives
 * the new absolute count, never a delta. `count <= 0` deletes the day's
 * row (a no-op if it doesn't exist) so "no row" stays the only shape of
 * "not done"; `count > 0` upserts on the `(habit_id, date)` unique
 * constraint — idempotent against a double-click sending the same value
 * twice, which is the only repeat-submission risk a single-user app has.
 */
export async function setHabitLog(input: SetHabitLogInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = setHabitLogSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const date = parsed.data.date ?? toLocalISODate(todayInTimeZone());

  if (parsed.data.count <= 0) {
    const { error } = await supabase
      .from("habit_logs")
      .delete()
      .eq("habit_id", parsed.data.habitId)
      .eq("date", date);
    if (error) return { error: "Záznam sa nepodarilo odstrániť." };
  } else {
    const { error } = await supabase
      .from("habit_logs")
      .upsert(
        { user_id: user.id, habit_id: parsed.data.habitId, date, count: parsed.data.count },
        { onConflict: "habit_id,date" },
      );
    if (error) return { error: "Návyk sa nepodarilo zaznačiť." };
  }

  revalidateHabitPaths();
  return { error: null };
}
