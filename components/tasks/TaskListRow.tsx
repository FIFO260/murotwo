"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";

import { GlassCheckbox, GlassListRow } from "@/components/glass";
import { PriorityBadge } from "@/components/tasks/PriorityBadge";
import { SubtaskProgressBadge } from "@/components/tasks/SubtaskProgressBadge";
import { TaskFormSheet } from "@/components/tasks/TaskFormSheet";
import { formatIsoDate } from "@/lib/format";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { completeTask, reopenTask } from "@/lib/tasks/actions";
import { subtaskProgress } from "@/lib/tasks/calc/visibility";
import type { Project } from "@/lib/tasks/projects/queries";
import type { Task, TaskTag } from "@/lib/tasks/queries";
import type { TaskPriority } from "@/lib/tasks/schemas";
import type { Tag } from "@/lib/tasks/tags/queries";
import { cn } from "@/lib/utils";

type TaskListRowProps = {
  task: Task;
  allTasks: Task[];
  projects: Project[];
  tags: Tag[];
  taskTags: TaskTag[];
  /** Po termíne / Hotové rows aren't drag targets — rendered without a drag handle or sortable binding. */
  draggable?: boolean;
};

export function TaskListRow({ task, allTasks, projects, tags, taskTags, draggable = true }: TaskListRowProps) {
  const sortable = useSortable({ id: task.id, disabled: !draggable });
  const { run: runComplete } = useServerAction(completeTask, { successMessage: "Úloha hotová." });
  const { run: runReopen } = useServerAction(reopenTask, { successMessage: "Úloha znova otvorená." });

  const subtasks = allTasks.filter((t) => t.parent_id === task.id);
  const progress = subtaskProgress(subtasks);
  const project = projects.find((p) => p.id === task.project_id);
  const isDone = task.status === "done";

  return (
    <GlassListRow
      ref={draggable ? sortable.setNodeRef : undefined}
      style={draggable ? { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition } : undefined}
      className={draggable && sortable.isDragging ? "opacity-40" : undefined}
      leading={
        <span className="flex items-center gap-2">
          {draggable && (
            // -m-[5px]/p-[5px] grows the hit area to 24px (WCAG 2.5.8) without
            // changing the icon's visual size — same pattern as TaskKanbanCard.
            <button
              type="button"
              {...sortable.attributes}
              {...sortable.listeners}
              onClick={(event) => event.stopPropagation()}
              className="-m-[5px] cursor-grab touch-none p-[5px] text-text-disabled hover:text-text-muted"
              aria-label="Presunúť úlohu"
            >
              <GripVertical className="size-3.5" />
            </button>
          )}
          <GlassCheckbox
            checked={isDone}
            aria-label={`${isDone ? "Znova otvoriť" : "Dokončiť"} úlohu: ${task.title}`}
            onClick={(event) => event.stopPropagation()}
            onCheckedChange={(checked) => {
              if (checked) runComplete({ id: task.id });
              else runReopen({ id: task.id });
            }}
          />
        </span>
      }
      trailing={
        <span className="flex items-center gap-2">
          {progress.total > 0 && <SubtaskProgressBadge done={progress.done} total={progress.total} />}
          {task.due_date && (
            <span className="text-[11px] tabular-nums text-text-muted">{formatIsoDate(task.due_date)}</span>
          )}
          {project && (
            <span className="rounded-full bg-[var(--glass-strong-bg)] px-2 py-0.5 text-[10.5px] text-text-secondary">
              {project.name}
            </span>
          )}
          <PriorityBadge priority={task.priority as TaskPriority} />
        </span>
      }
    >
      <TaskFormSheet
        task={task}
        allTasks={allTasks}
        projects={projects}
        tags={tags}
        taskTags={taskTags}
        trigger={
          <span className={cn("cursor-pointer", isDone && "text-text-muted line-through")}>{task.title}</span>
        }
      />
    </GlassListRow>
  );
}
