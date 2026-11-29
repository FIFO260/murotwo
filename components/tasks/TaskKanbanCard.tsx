"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";

import { PriorityBadge } from "@/components/tasks/PriorityBadge";
import { SubtaskProgressBadge } from "@/components/tasks/SubtaskProgressBadge";
import { TaskFormSheet } from "@/components/tasks/TaskFormSheet";
import { formatIsoDate } from "@/lib/format";
import { glassSurface } from "@/lib/glass";
import { subtaskProgress } from "@/lib/tasks/calc/visibility";
import type { Project } from "@/lib/tasks/projects/queries";
import type { Task, TaskTag } from "@/lib/tasks/queries";
import type { TaskPriority } from "@/lib/tasks/schemas";
import type { Tag } from "@/lib/tasks/tags/queries";
import { cn } from "@/lib/utils";

type TaskKanbanCardProps = {
  task: Task;
  allTasks: Task[];
  projects: Project[];
  tags: Tag[];
  taskTags: TaskTag[];
  todayISO: string;
};

export function TaskKanbanCard({ task, allTasks, projects, tags, taskTags, todayISO }: TaskKanbanCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  const subtasks = allTasks.filter((t) => t.parent_id === task.id);
  const progress = subtaskProgress(subtasks);
  const isLate = task.due_date !== null && task.due_date < todayISO && task.status !== "done";

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={glassSurface("strong", cn("rounded-glass-sm p-3", isDragging && "opacity-40"))}
    >
      <TaskFormSheet
        task={task}
        allTasks={allTasks}
        projects={projects}
        tags={tags}
        taskTags={taskTags}
        trigger={
          <div className="flex cursor-pointer flex-col gap-1.5">
            <div className="flex items-start gap-2">
              {/* p-[5px] around a size-3.5 (14px) icon grows the hit area to 24px — WCAG 2.5.8's
                  minimum — without changing the icon's visual size. */}
              <button
                type="button"
                {...attributes}
                {...listeners}
                onClick={(event) => event.stopPropagation()}
                className="-m-[5px] shrink-0 cursor-grab touch-none p-[5px] text-text-disabled hover:text-text-muted"
                aria-label="Presunúť úlohu"
              >
                <GripVertical className="size-3.5" />
              </button>
              <span className="flex-1 text-sm text-text-primary">{task.title}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pl-5">
              <PriorityBadge priority={task.priority as TaskPriority} />
              {progress.total > 0 && <SubtaskProgressBadge done={progress.done} total={progress.total} />}
              {task.due_date && (
                <span className={cn("text-[11px] tabular-nums text-text-muted", isLate && "text-negative")}>
                  {formatIsoDate(task.due_date)}
                </span>
              )}
            </div>
          </div>
        }
      />
    </li>
  );
}
