"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { createTagSchema, tagIdSchema, type CreateTagInput, type TagIdInput } from "@/lib/tasks/tags/schemas";

type ActionResult = { error: string | null };

function revalidateTaskPaths() {
  revalidatePath("/ulohy");
}

export async function createTag(input: CreateTagInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createTagSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("tags")
    .insert({ user_id: user.id, name: parsed.data.name, color: parsed.data.color });

  if (error) {
    if (error.code === "23505") return { error: "Tento štítok už existuje." };
    return { error: "Štítok sa nepodarilo vytvoriť." };
  }

  revalidateTaskPaths();
  return { error: null };
}

/** `on delete cascade` on task_tags — detaches the tag from every task that had it. */
export async function deleteTag(input: TagIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = tagIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("tags").delete().eq("id", parsed.data.id);

  if (error) return { error: "Štítok sa nepodarilo zmazať." };

  revalidateTaskPaths();
  return { error: null };
}
