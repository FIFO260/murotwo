import { cookies } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";

import { SectionHeader, Skeleton } from "@/components/glass";
import { TasksBoard } from "@/components/tasks/TasksBoard";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { getTasksForUser, getTaskTagsForUser } from "@/lib/tasks/queries";
import { getProjects } from "@/lib/tasks/projects/queries";
import { getTags } from "@/lib/tasks/tags/queries";
import { DEFAULT_TASKS_VIEW, TASKS_VIEW_COOKIE, isTasksView } from "@/lib/tasks/view";

async function TasksSection() {
  // "today" + the cookies() read are both dynamic APIs — connection() first,
  // same Cache Components rule as every other page's data section.
  await connection();
  const todayISO = toLocalISODate(todayInTimeZone());

  const cookieStore = await cookies();
  const viewCookie = cookieStore.get(TASKS_VIEW_COOKIE)?.value;
  const initialView = isTasksView(viewCookie) ? viewCookie : DEFAULT_TASKS_VIEW;

  const [tasks, projects, tags, taskTags] = await Promise.all([
    getTasksForUser(),
    getProjects(),
    getTags(),
    getTaskTagsForUser(),
  ]);

  return (
    <TasksBoard
      initialTasks={tasks}
      allProjects={projects}
      tags={tags}
      taskTags={taskTags}
      initialView={initialView}
      todayISO={todayISO}
    />
  );
}

function TasksSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

export default function TasksPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Úlohy" description="Zoznam, kanban, projekty a opakované úlohy na jednom mieste." />
      <Suspense fallback={<TasksSkeleton />}>
        <TasksSection />
      </Suspense>
    </div>
  );
}
