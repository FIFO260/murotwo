"use client";

import { Repeat } from "lucide-react";

import { EmptyState, GlassList, GlassListRow } from "@/components/glass";
import { TaskFormSheet } from "@/components/tasks/TaskFormSheet";
import { formatIsoDate } from "@/lib/format";
import { describeRruleSk } from "@/lib/tasks/calc/recurrence";
import { isTopLevelTask } from "@/lib/tasks/calc/visibility";
import type { Project } from "@/lib/tasks/projects/queries";
import type { Task, TaskTag } from "@/lib/tasks/queries";
import type { Tag } from "@/lib/tasks/tags/queries";

type TaskRecurringViewProps = {
  tasks: Task[];
  allTasks: Task[];
  projects: Project[];
  tags: Tag[];
  taskTags: TaskTag[];
};

/** The active occurrence only — once one is completed, the generated next occurrence takes its place here. */
export function TaskRecurringView({ tasks, allTasks, projects, tags, taskTags }: TaskRecurringViewProps) {
  const recurring = tasks
    .filter(isTopLevelTask)
    .filter((task) => task.rrule !== null && task.status !== "done")
    .sort((a, b) => (a.due_date! < b.due_date! ? -1 : a.due_date! > b.due_date! ? 1 : 0));

  if (recurring.length === 0) {
    return <EmptyState icon={Repeat} title="Žiadne opakované úlohy" />;
  }

  return (
    <GlassList className="rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1">
      {recurring.map((task) => (
        <GlassListRow
          key={task.id}
          leading={<Repeat className="size-4" aria-hidden />}
          trailing={<span>ďalší výskyt {formatIsoDate(task.due_date!)}</span>}
        >
          <TaskFormSheet
            task={task}
            allTasks={allTasks}
            projects={projects}
            tags={tags}
            taskTags={taskTags}
            trigger={
              <span className="flex cursor-pointer flex-col">
                <span className="text-text-primary">{task.title}</span>
                <span className="text-xs text-text-muted">{describeRruleSk(task.rrule!)}</span>
              </span>
            }
          />
        </GlassListRow>
      ))}
    </GlassList>
  );
}
