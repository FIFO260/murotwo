"use server";

import { revalidatePath } from "next/cache";

import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { positionAtEnd } from "@/lib/tasks/calc/ordering";
import { buildNextOccurrenceTask, copySubtasksAsUnchecked } from "@/lib/tasks/calc/recurrence";
import { parseQuickAddTask } from "@/lib/tasks/calc/quick-add";
import {
  attachTagSchema,
  createSubtaskSchema,
  createTaskSchema,
  quickAddTaskSchema,
  taskIdSchema,
  updateTaskPositionSchema,
  updateTaskSchema,
  type AttachTagInput,
  type CreateSubtaskInput,
  type CreateTaskInput,
  type QuickAddTaskInput,
  type TaskIdInput,
  type UpdateTaskPositionInput,
  type UpdateTaskInput,
} from "@/lib/tasks/schemas";
import type { TablesUpdate } from "@/lib/types/database";

type ActionResult = { error: string | null };
type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;
type TaskUpdate = TablesUpdate<"tasks">;

function revalidateTaskPaths() {
  revalidatePath("/ulohy");
  revalidatePath("/kalendar"); // tasks with a due date are a calendar layer (F5)
  revalidatePath("/");
}

/** Position at the end of the given group, ordered the same way every view sorts within a group. */
async function nextPositionInGroup(
  supabase: SupabaseServerClient,
  userId: string,
  filter: { parentId: string | null; status?: string },
): Promise<string> {
  let query = supabase
    .from("tasks")
    .select("position")
    .eq("user_id", userId)
    .order("position", { ascending: true });

  query = filter.parentId === null ? query.is("parent_id", null) : query.eq("parent_id", filter.parentId);
  if (filter.status) query = query.eq("status", filter.status);

  const { data } = await query;
  return positionAtEnd((data ?? []).map((row) => row.position));
}

/**
 * Shared by `completeTask` and `updateTaskPosition` (dropping a card into
 * Kanban's "Hotovo" column goes through the same sequence, not a
 * duplicate path). Insert-then-mark-done, in that order: if the process
 * dies between the two, the next attempt's insert hits the
 * `tasks_generated_from_uq` unique index and no-ops instead of doubling
 * up — the idempotency guard this order exists for.
 */
async function completeTaskAndMaybeGenerateNext(
  supabase: SupabaseServerClient,
  userId: string,
  taskId: string,
  extraFields: TaskUpdate = {},
): Promise<ActionResult> {
  const { data: task, error: fetchError } = await supabase.from("tasks").select("*").eq("id", taskId).single();
  if (fetchError || !task) return { error: "Úloha sa nenašla." };

  if (task.rrule) {
    const position = await nextPositionInGroup(supabase, userId, { parentId: null, status: "todo" });
    const nextTask = buildNextOccurrenceTask(
      {
        id: task.id,
        title: task.title,
        description: task.description,
        priority: task.priority,
        project_id: task.project_id,
        goal_id: task.goal_id,
        rrule: task.rrule,
        due_date: task.due_date!,
      },
      position,
    );

    if (nextTask) {
      const { data: inserted, error: insertError } = await supabase
        .from("tasks")
        .insert({ user_id: userId, ...nextTask })
        .select("id")
        .single();

      if (insertError && insertError.code !== "23505") {
        return { error: "Ďalší výskyt sa nepodarilo vytvoriť." };
      }

      if (!insertError && inserted) {
        const { data: subtasks } = await supabase.from("tasks").select("title").eq("parent_id", taskId);
        if (subtasks && subtasks.length > 0) {
          const copies = copySubtasksAsUnchecked(subtasks);
          const positions = positionsForCount(copies.length);
          await supabase.from("tasks").insert(
            copies.map((copy, index) => ({
              user_id: userId,
              parent_id: inserted.id,
              title: copy.title,
              status: copy.status,
              position: positions[index],
            })),
          );
        }
      }
    }
  }

  const { error: updateError } = await supabase
    .from("tasks")
    .update({ status: "done", completed_at: new Date().toISOString(), ...extraFields })
    .eq("id", taskId);

  if (updateError) return { error: "Úlohu sa nepodarilo dokončiť." };
  return { error: null };
}

/** N ascending position keys, generated one after another from the start. */
function positionsForCount(count: number): string[] {
  const positions: string[] = [];
  for (let i = 0; i < count; i++) {
    positions.push(positionAtEnd(positions));
  }
  return positions;
}

export async function createTask(input: CreateTaskInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createTaskSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const position = await nextPositionInGroup(supabase, user.id, { parentId: null, status: "todo" });

  const { data: inserted, error } = await supabase
    .from("tasks")
    .insert({
      user_id: user.id,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      priority: parsed.data.priority,
      due_date: parsed.data.dueDate ?? null,
      due_time: parsed.data.dueTime ?? null,
      project_id: parsed.data.projectId ?? null,
      goal_id: parsed.data.goalId ?? null,
      rrule: parsed.data.rrule ?? null,
      position,
    })
    .select("id")
    .single();

  if (error || !inserted) return { error: "Úlohu sa nepodarilo vytvoriť." };

  if (parsed.data.tagIds && parsed.data.tagIds.length > 0) {
    await supabase
      .from("task_tags")
      .insert(parsed.data.tagIds.map((tagId) => ({ task_id: inserted.id, tag_id: tagId, user_id: user.id })));
  }

  revalidateTaskPaths();
  return { error: null };
}

export async function updateTask(input: UpdateTaskInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateTaskSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const update: TaskUpdate = {
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    priority: parsed.data.priority,
    due_date: parsed.data.dueDate ?? null,
    due_time: parsed.data.dueTime ?? null,
    project_id: parsed.data.projectId ?? null,
    goal_id: parsed.data.goalId ?? null,
    rrule: parsed.data.rrule ?? null,
  };
  // Only present when the form's (done-task-only-hidden) Stav field was
  // rendered — never touches status on an already-done task.
  if (parsed.data.status !== undefined) update.status = parsed.data.status;

  const { error } = await supabase.from("tasks").update(update).eq("id", parsed.data.id);

  if (error) return { error: "Úlohu sa nepodarilo upraviť." };

  revalidateTaskPaths();
  return { error: null };
}

export async function deleteTask(input: TaskIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = taskIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("tasks").delete().eq("id", parsed.data.id);
  if (error) return { error: "Úlohu sa nepodarilo zmazať." };

  revalidateTaskPaths();
  return { error: null };
}

/** Same operation as `deleteTask` — named separately so UI call sites read clearly (deleting a subtask vs. a task). */
export const deleteSubtask = deleteTask;

export async function completeTask(input: TaskIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = taskIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const result = await completeTaskAndMaybeGenerateNext(supabase, user.id, parsed.data.id);
  if (result.error) return result;

  revalidateTaskPaths();
  return { error: null };
}

/** For an accidentally completed task — does not undo an already-generated next occurrence (§6 of the plan). */
export async function reopenTask(input: TaskIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = taskIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("tasks")
    .update({ status: "todo", completed_at: null })
    .eq("id", parsed.data.id);

  if (error) return { error: "Úlohu sa nepodarilo znova otvoriť." };

  revalidateTaskPaths();
  return { error: null };
}

/**
 * Reorder within a group, or move to a different group (Kanban column,
 * Zoznam date bucket, Projekty group) — always patches `position` plus
 * whichever single domain field changed. Moving into `status: "done"`
 * goes through the same completion sequence as `completeTask`, not a
 * separate "just flip the column" path.
 */
export async function updateTaskPosition(input: UpdateTaskPositionInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateTaskPositionSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();

  if (parsed.data.status === "done") {
    const extraFields: TaskUpdate = { position: parsed.data.position };
    if (parsed.data.projectId !== undefined) extraFields.project_id = parsed.data.projectId;
    if (parsed.data.dueDate !== undefined) extraFields.due_date = parsed.data.dueDate;

    const result = await completeTaskAndMaybeGenerateNext(supabase, user.id, parsed.data.id, extraFields);
    if (result.error) return result;

    revalidateTaskPaths();
    return { error: null };
  }

  const patch: TaskUpdate = { position: parsed.data.position };
  if (parsed.data.status !== undefined) patch.status = parsed.data.status;
  if (parsed.data.dueDate !== undefined) patch.due_date = parsed.data.dueDate;
  if (parsed.data.projectId !== undefined) patch.project_id = parsed.data.projectId;

  const { error } = await supabase.from("tasks").update(patch).eq("id", parsed.data.id);
  if (error) return { error: "Úlohu sa nepodarilo presunúť." };

  revalidateTaskPaths();
  return { error: null };
}

export async function createSubtask(input: CreateSubtaskInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createSubtaskSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { data: parent, error: parentError } = await supabase
    .from("tasks")
    .select("parent_id")
    .eq("id", parsed.data.parentId)
    .single();

  if (parentError || !parent) return { error: "Nadradená úloha sa nenašla." };
  if (parent.parent_id !== null) return { error: "Podúlohy môžu byť len jednu úroveň hlboko." };

  const position = await nextPositionInGroup(supabase, user.id, { parentId: parsed.data.parentId });

  const { error } = await supabase.from("tasks").insert({
    user_id: user.id,
    title: parsed.data.title,
    parent_id: parsed.data.parentId,
    position,
  });

  if (error) return { error: "Podúlohu sa nepodarilo vytvoriť." };

  revalidateTaskPaths();
  return { error: null };
}

export async function toggleSubtask(input: TaskIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = taskIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { data: subtask, error: fetchError } = await supabase
    .from("tasks")
    .select("status")
    .eq("id", parsed.data.id)
    .single();

  if (fetchError || !subtask) return { error: "Podúloha sa nenašla." };

  const newStatus = subtask.status === "done" ? "todo" : "done";
  const { error } = await supabase
    .from("tasks")
    .update({ status: newStatus, completed_at: newStatus === "done" ? new Date().toISOString() : null })
    .eq("id", parsed.data.id);

  if (error) return { error: "Podúlohu sa nepodarilo upraviť." };

  revalidateTaskPaths();
  return { error: null };
}

/** The one real quick-add branch F3 ships — "úloha zajtra prezentácia" and its date-token variants. */
export async function quickAddTask(input: QuickAddTaskInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = quickAddTaskSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const today = toLocalISODate(todayInTimeZone());
  const { title, dueDate } = parseQuickAddTask(parsed.data.rawText, today);
  if (title.trim().length === 0) return { error: "Zadaj názov úlohy." };

  const supabase = await createClient();
  const position = await nextPositionInGroup(supabase, user.id, { parentId: null, status: "todo" });

  const { error } = await supabase.from("tasks").insert({
    user_id: user.id,
    title: title.trim(),
    due_date: dueDate,
    position,
  });

  if (error) return { error: "Úlohu sa nepodarilo vytvoriť." };

  revalidateTaskPaths();
  return { error: null };
}

export async function attachTag(input: AttachTagInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = attachTagSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("task_tags")
    .insert({ task_id: parsed.data.taskId, tag_id: parsed.data.tagId, user_id: user.id });

  if (error && error.code !== "23505") return { error: "Štítok sa nepodarilo pridať." };

  revalidateTaskPaths();
  return { error: null };
}

export async function detachTag(input: AttachTagInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = attachTagSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("task_tags")
    .delete()
    .eq("task_id", parsed.data.taskId)
    .eq("tag_id", parsed.data.tagId);

  if (error) return { error: "Štítok sa nepodarilo odobrať." };

  revalidateTaskPaths();
  return { error: null };
}
