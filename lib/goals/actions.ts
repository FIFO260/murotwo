"use server";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { revalidateGoalPaths } from "@/lib/goals/revalidate";
import {
  createGoalSchema,
  goalIdSchema,
  setGoalStatusSchema,
  setGoalWeightsSchema,
  updateGoalSchema,
  type CreateGoalInput,
  type GoalIdInput,
  type SetGoalStatusInput,
  type SetGoalWeightsInput,
  type UpdateGoalInput,
} from "@/lib/goals/schemas";
import type { Json, TablesUpdate } from "@/lib/types/database";

type ActionResult = { error: string | null };
type GoalUpdate = TablesUpdate<"goals">;

export async function createGoal(input: CreateGoalInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createGoalSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("goals").insert({
    user_id: user.id,
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    area: parsed.data.area,
    deadline: parsed.data.deadline ?? null,
    icon: parsed.data.icon,
    color: parsed.data.color,
    progress_mode: parsed.data.progressMode,
    manual_progress_percent: parsed.data.manualProgressPercent ?? null,
  });

  if (error) return { error: "Cieľ sa nepodarilo vytvoriť." };

  revalidateGoalPaths();
  return { error: null };
}

export async function updateGoal(input: UpdateGoalInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateGoalSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const update: GoalUpdate = {
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    area: parsed.data.area,
    deadline: parsed.data.deadline ?? null,
    icon: parsed.data.icon,
    color: parsed.data.color,
    progress_mode: parsed.data.progressMode,
    manual_progress_percent: parsed.data.manualProgressPercent ?? null,
  };

  const { error } = await supabase.from("goals").update(update).eq("id", parsed.data.id);
  if (error) return { error: "Cieľ sa nepodarilo upraviť." };

  revalidateGoalPaths();
  return { error: null };
}

/** One-click "Splnené"/"Archivovať"/"Obnoviť" switch, outside the full edit form — same shape as tasks' completeTask-adjacent toggles. */
export async function setGoalStatus(input: SetGoalStatusInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = setGoalStatusSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("goals").update({ status: parsed.data.status }).eq("id", parsed.data.id);
  if (error) return { error: "Stav cieľa sa nepodarilo zmeniť." };

  revalidateGoalPaths();
  return { error: null };
}

/** Cascades goal_milestones (on delete cascade); tasks.goal_id/habits.goal_id fall back to null (on delete set null). */
export async function deleteGoal(input: GoalIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = goalIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("goals").delete().eq("id", parsed.data.id);
  if (error) return { error: "Cieľ sa nepodarilo zmazať." };

  revalidateGoalPaths();
  return { error: null };
}

/** `weights: null` = equal split (computeGoalProgressPercent's own default) — same contract as the editor's "Rovnomerne" reset. */
export async function setGoalWeights(input: SetGoalWeightsInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = setGoalWeightsSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("goals")
    .update({ progress_weights: parsed.data.weights as Json })
    .eq("id", parsed.data.id);
  if (error) return { error: "Váhy sa nepodarilo uložiť." };

  revalidateGoalPaths();
  return { error: null };
}
