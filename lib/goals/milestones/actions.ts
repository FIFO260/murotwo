"use server";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { revalidateGoalPaths } from "@/lib/goals/revalidate";
import {
  createMilestoneSchema,
  milestoneIdSchema,
  updateMilestoneSchema,
  type CreateMilestoneInput,
  type MilestoneIdInput,
  type UpdateMilestoneInput,
} from "@/lib/goals/milestones/schemas";
import type { TablesUpdate } from "@/lib/types/database";

type ActionResult = { error: string | null };
type MilestoneUpdate = TablesUpdate<"goal_milestones">;

export async function createMilestone(input: CreateMilestoneInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createMilestoneSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("goal_milestones").insert({
    user_id: user.id,
    goal_id: parsed.data.goalId,
    title: parsed.data.title,
    due_date: parsed.data.dueDate ?? null,
  });

  if (error) return { error: "Míľnik sa nepodarilo vytvoriť." };

  revalidateGoalPaths();
  return { error: null };
}

export async function updateMilestone(input: UpdateMilestoneInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateMilestoneSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const update: MilestoneUpdate = {};
  if (parsed.data.title !== undefined) update.title = parsed.data.title;
  if (parsed.data.dueDate !== undefined) update.due_date = parsed.data.dueDate ?? null;

  const { error } = await supabase.from("goal_milestones").update(update).eq("id", parsed.data.id);
  if (error) return { error: "Míľnik sa nepodarilo upraviť." };

  revalidateGoalPaths();
  return { error: null };
}

export async function toggleMilestone(input: MilestoneIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = milestoneIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { data: milestone, error: fetchError } = await supabase
    .from("goal_milestones")
    .select("done")
    .eq("id", parsed.data.id)
    .single();

  if (fetchError || !milestone) return { error: "Míľnik sa nenašiel." };

  const done = !milestone.done;
  const { error } = await supabase
    .from("goal_milestones")
    .update({ done, done_at: done ? new Date().toISOString() : null })
    .eq("id", parsed.data.id);

  if (error) return { error: "Míľnik sa nepodarilo upraviť." };

  revalidateGoalPaths();
  return { error: null };
}

export async function deleteMilestone(input: MilestoneIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = milestoneIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("goal_milestones").delete().eq("id", parsed.data.id);
  if (error) return { error: "Míľnik sa nepodarilo zmazať." };

  revalidateGoalPaths();
  return { error: null };
}
