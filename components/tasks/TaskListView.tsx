"use client";

import { ChevronRight } from "lucide-react";
import { DndContext, type DragEndEvent } from "@dnd-kit/core";

import { GlassList } from "@/components/glass";
import { DroppableTaskGroup } from "@/components/tasks/DroppableTaskGroup";
import { TaskListRow } from "@/components/tasks/TaskListRow";
import {
  dateForBucketDrop,
  groupTasksByBucket,
  isTentoTyzdenBucketAvailable,
  type DueBucket,
} from "@/lib/tasks/calc/buckets";
import { positionForIndex } from "@/lib/tasks/calc/ordering";
import { isRecentlyCompleted, isTopLevelTask } from "@/lib/tasks/calc/visibility";
import type { Project } from "@/lib/tasks/projects/queries";
import type { Task, TaskTag } from "@/lib/tasks/queries";
import type { Tag } from "@/lib/tasks/tags/queries";
import { useTaskDndSensors } from "@/lib/tasks/useTaskDndSensors";
import { useUpdateTaskPosition } from "@/lib/tasks/useTasksQuery";

type DraggableBucket = Exclude<DueBucket, "po-terminu">;
const DRAGGABLE_BUCKETS: DraggableBucket[] = ["dnes", "zajtra", "tento-tyzden", "neskor", "bez-terminu"];

const BUCKET_LABELS: Record<DueBucket, string> = {
  dnes: "Dnes",
  zajtra: "Zajtra",
  "tento-tyzden": "Tento týždeň",
  neskor: "Neskôr",
  "bez-terminu": "Bez termínu",
  "po-terminu": "Po termíne",
};

function containerId(bucket: DraggableBucket): string {
  return `bucket:${bucket}`;
}

type TaskListViewProps = {
  tasks: Task[];
  allTasks: Task[];
  projects: Project[];
  tags: Tag[];
  taskTags: TaskTag[];
  todayISO: string;
};

export function TaskListView({ tasks, allTasks, projects, tags, taskTags, todayISO }: TaskListViewProps) {
  const sensors = useTaskDndSensors();
  const { mutate } = useUpdateTaskPosition();

  const topLevel = tasks.filter(isTopLevelTask);
  const openTasks = topLevel.filter((task) => task.status !== "done");
  const groups = groupTasksByBucket(openTasks, todayISO);

  const doneTasks = topLevel
    .filter((task) => task.status === "done" && task.completed_at && isRecentlyCompleted(task.completed_at, todayISO))
    .sort((a, b) => (b.completed_at! < a.completed_at! ? -1 : b.completed_at! > a.completed_at! ? 1 : 0));

  const tentoTyzdenAvailable = isTentoTyzdenBucketAvailable(todayISO);
  const visibleBuckets = DRAGGABLE_BUCKETS.filter((bucket) => bucket !== "tento-tyzden" || tentoTyzdenAvailable);

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeTask = openTasks.find((task) => task.id === active.id);
    if (!activeTask) return;

    const overId = String(over.id);
    const targetBucket: DraggableBucket | undefined = overId.startsWith("bucket:")
      ? (overId.slice("bucket:".length) as DraggableBucket)
      : visibleBuckets.find((bucket) => groups[bucket].some((task) => task.id === overId));
    if (!targetBucket || !visibleBuckets.includes(targetBucket)) return;

    const siblings = groups[targetBucket].filter((task) => task.id !== activeTask.id);
    const overIndex = siblings.findIndex((task) => task.id === overId);
    const targetIndex = overIndex === -1 ? siblings.length : overIndex;
    const newPosition = positionForIndex(siblings.map((task) => task.position), targetIndex);
    const newDueDate = dateForBucketDrop(targetBucket, todayISO);

    mutate({ id: activeTask.id, position: newPosition, dueDate: newDueDate });
  }

  return (
    // Explicit id — see TaskKanbanView.tsx for why (dnd-kit SSR hydration mismatch otherwise).
    <DndContext id="task-zoznam" sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="flex flex-col gap-5">
        {/* Overdue first (F7 block A): it needs attention most — it used to sit last, below the fold on a phone. */}
        {groups["po-terminu"].length > 0 && (
          <section>
            <div className="mb-2 flex items-baseline gap-2 text-xs font-semibold uppercase tracking-wide text-negative">
              {BUCKET_LABELS["po-terminu"]}
              <span className="tabular-nums text-negative/70">{groups["po-terminu"].length}</span>
            </div>
            <GlassList className="rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1">
              {groups["po-terminu"].map((task) => (
                <TaskListRow
                  key={task.id}
                  task={task}
                  allTasks={allTasks}
                  projects={projects}
                  tags={tags}
                  taskTags={taskTags}
                  draggable={false}
                />
              ))}
            </GlassList>
          </section>
        )}

        {visibleBuckets.map((bucket) => {
          const bucketTasks = groups[bucket];
          // Always rendered, even at 0 — every bucket here is a live drag
          // target (confirmed via /impeccable critique: hiding it at 0
          // silently broke dropping a task into an empty bucket, not just
          // the empty-state cosmetics).

          return (
            <section key={bucket}>
              <div className="mb-2 flex items-baseline gap-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                {BUCKET_LABELS[bucket]}
                <span className="tabular-nums text-text-muted">{bucketTasks.length}</span>
              </div>
              <DroppableTaskGroup id={containerId(bucket)} taskIds={bucketTasks.map((task) => task.id)}>
                <GlassList className="rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1">
                  {bucketTasks.map((task) => (
                    <TaskListRow
                      key={task.id}
                      task={task}
                      allTasks={allTasks}
                      projects={projects}
                      tags={tags}
                      taskTags={taskTags}
                    />
                  ))}
                </GlassList>
              </DroppableTaskGroup>
            </section>
          );
        })}

        {doneTasks.length > 0 && (
          <details className="group mt-2">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden />
              Hotové (posledných 7 dní)
              <span className="tabular-nums text-text-muted">{doneTasks.length}</span>
            </summary>
            <GlassList className="mt-2 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1">
              {doneTasks.map((task) => (
                <TaskListRow
                  key={task.id}
                  task={task}
                  allTasks={allTasks}
                  projects={projects}
                  tags={tags}
                  taskTags={taskTags}
                  draggable={false}
                />
              ))}
            </GlassList>
          </details>
        )}
      </div>
    </DndContext>
  );
}
