"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { positionAtEnd } from "@/lib/tasks/calc/ordering";
import {
  createProjectSchema,
  projectIdSchema,
  updateProjectSchema,
  type CreateProjectInput,
  type ProjectIdInput,
  type UpdateProjectInput,
} from "@/lib/tasks/projects/schemas";

type ActionResult = { error: string | null };

function revalidateTaskPaths() {
  revalidatePath("/ulohy");
}

export async function createProject(input: CreateProjectInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createProjectSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("projects")
    .select("position")
    .eq("user_id", user.id)
    .order("position", { ascending: true });

  const position = positionAtEnd((existing ?? []).map((row) => row.position));

  const { error } = await supabase.from("projects").insert({
    user_id: user.id,
    name: parsed.data.name,
    color: parsed.data.color,
    icon: parsed.data.icon,
    position,
  });

  if (error) return { error: "Projekt sa nepodarilo vytvoriť." };

  revalidateTaskPaths();
  return { error: null };
}

export async function updateProject(input: UpdateProjectInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateProjectSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("projects")
    .update({ name: parsed.data.name, color: parsed.data.color, icon: parsed.data.icon })
    .eq("id", parsed.data.id);

  if (error) return { error: "Projekt sa nepodarilo upraviť." };

  revalidateTaskPaths();
  return { error: null };
}

export async function archiveProject(input: ProjectIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = projectIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("projects").update({ archived: true }).eq("id", parsed.data.id);

  if (error) return { error: "Projekt sa nepodarilo archivovať." };

  revalidateTaskPaths();
  return { error: null };
}

/** Tasks in the project aren't touched — `on delete set null` just clears their project_id. */
export async function deleteProject(input: ProjectIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = projectIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("projects").delete().eq("id", parsed.data.id);

  if (error) return { error: "Projekt sa nepodarilo zmazať." };

  revalidateTaskPaths();
  return { error: null };
}
