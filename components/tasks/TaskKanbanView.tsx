"use client";

import { DndContext, type DragEndEvent } from "@dnd-kit/core";

import { KanbanColumn } from "@/components/tasks/KanbanColumn";
import { TaskKanbanCard } from "@/components/tasks/TaskKanbanCard";
import { isRecentlyCompleted, isTopLevelTask } from "@/lib/tasks/calc/visibility";
import { positionForIndex } from "@/lib/tasks/calc/ordering";
import type { Project } from "@/lib/tasks/projects/queries";
import type { Task, TaskTag } from "@/lib/tasks/queries";
import type { TaskStatus } from "@/lib/tasks/schemas";
import type { Tag } from "@/lib/tasks/tags/queries";
import { useTaskDndSensors } from "@/lib/tasks/useTaskDndSensors";
import { useUpdateTaskPosition } from "@/lib/tasks/useTasksQuery";

const COLUMNS: { status: TaskStatus; title: string }[] = [
  { status: "todo", title: "Na urobenie" },
  { status: "in_progress", title: "Rozpracované" },
  { status: "done", title: "Hotovo" },
];

function containerId(status: TaskStatus): string {
  return `status:${status}`;
}

type TaskKanbanViewProps = {
  tasks: Task[];
  allTasks: Task[];
  projects: Project[];
  tags: Tag[];
  taskTags: TaskTag[];
  todayISO: string;
};

export function TaskKanbanView({ tasks, allTasks, projects, tags, taskTags, todayISO }: TaskKanbanViewProps) {
  const sensors = useTaskDndSensors();
  const { mutate } = useUpdateTaskPosition();

  const topLevel = tasks.filter(isTopLevelTask);
  const sort = (a: Task, b: Task) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0);

  const columns: Record<TaskStatus, Task[]> = {
    todo: topLevel.filter((t) => t.status === "todo").sort(sort),
    in_progress: topLevel.filter((t) => t.status === "in_progress").sort(sort),
    done: topLevel
      .filter((t) => t.status === "done" && t.completed_at && isRecentlyCompleted(t.completed_at, todayISO))
      .sort(sort),
  };

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeTask = topLevel.find((t) => t.id === active.id);
    if (!activeTask) return;

    const overId = String(over.id);
    const targetStatus = overId.startsWith("status:")
      ? (overId.slice("status:".length) as TaskStatus)
      : COLUMNS.map((c) => c.status).find((status) => columns[status].some((t) => t.id === overId));
    if (!targetStatus) return;

    const siblings = columns[targetStatus].filter((t) => t.id !== activeTask.id);
    const overIndex = siblings.findIndex((t) => t.id === overId);
    const targetIndex = overIndex === -1 ? siblings.length : overIndex;
    const newPosition = positionForIndex(siblings.map((t) => t.position), targetIndex);

    mutate({ id: activeTask.id, position: newPosition, status: targetStatus });
  }

  return (
    // Explicit id: dnd-kit's auto-generated aria-describedby id is a
    // module-scoped counter that increments differently between the SSR
    // pass and client hydration, which React flags as a hydration
    // mismatch — a known dnd-kit/SSR issue, fixed by making the id
    // deterministic instead of auto-assigned.
    <DndContext id="task-kanban" sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {COLUMNS.map(({ status, title }) => (
          <KanbanColumn
            key={status}
            id={containerId(status)}
            title={title}
            count={columns[status].length}
            taskIds={columns[status].map((t) => t.id)}
            suffix={
              status === "done" ? (
                <span className="ml-1 font-normal text-text-muted">· 7 dní</span>
              ) : undefined
            }
          >
            {columns[status].map((task) => (
              <TaskKanbanCard
                key={task.id}
                task={task}
                allTasks={allTasks}
                projects={projects}
                tags={tags}
                taskTags={taskTags}
                todayISO={todayISO}
              />
            ))}
          </KanbanColumn>
        ))}
      </div>
    </DndContext>
  );
}
