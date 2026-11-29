import { revalidatePath } from "next/cache";

/**
 * Shared by lib/goals/actions.ts and lib/goals/milestones/actions.ts — a
 * plain (non-"use server") module, since a "use server" file requires
 * every export to be an async Server Action; a shared sync helper can't
 * live inside one.
 */
export function revalidateGoalPaths() {
  revalidatePath("/ciele");
  revalidatePath("/navyky"); // habits can display a "linked to goal" chip
  revalidatePath("/");
}
