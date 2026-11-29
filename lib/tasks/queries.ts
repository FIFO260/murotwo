import "server-only";

import { connection } from "next/server";

import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { isTopLevelTask } from "@/lib/tasks/calc/visibility";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database";
import type { TaskSummary } from "@/types/overview";

export type Task = Tables<"tasks">;
export type TaskTag = Tables<"task_tags">;

/** Every task for the current user — subtasks included; views filter with isTopLevelTask/isRecentlyCompleted. */
export async function getTasksForUser(): Promise<Task[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").select("*").order("position", { ascending: true });

  if (error) throw error;
  return data;
}

export async function getTaskTagsForUser(): Promise<TaskTag[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("task_tags").select("*");

  if (error) throw error;
  return data;
}

/**
 * Overview card data. `dueToday` is every top-level task due today
 * (any status), `completedToday` how many of those are already done,
 * `overdue` the "po-terminu" count, and `nextTask` the nearest upcoming
 * (not overdue, not undated) incomplete task — what's coming up next,
 * not what's already late (that's the separate overdue badge).
 */
export async function getTaskSummary(): Promise<TaskSummary> {
  await connection();
  const today = toLocalISODate(todayInTimeZone());

  const tasks = (await getTasksForUser()).filter(isTopLevelTask);

  const dueTodayTasks = tasks.filter((task) => task.due_date === today);
  const completedToday = dueTodayTasks.filter((task) => task.status === "done").length;
  const overdue = tasks.filter(
    (task) => task.due_date !== null && task.due_date < today && task.status !== "done",
  ).length;

  const upcoming = tasks
    .filter((task) => task.status !== "done" && task.due_date !== null && task.due_date >= today)
    .sort((a, b) => (a.due_date! < b.due_date! ? -1 : a.due_date! > b.due_date! ? 1 : 0));

  return {
    dueToday: dueTodayTasks.length,
    completedToday,
    overdue,
    nextTask: upcoming[0]?.title ?? null,
    nextTaskId: upcoming[0]?.id ?? null,
  };
}
