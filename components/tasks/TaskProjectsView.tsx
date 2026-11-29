"use client";

import { ChevronRight } from "lucide-react";
import { DndContext, type DragEndEvent } from "@dnd-kit/core";

import { GlassList } from "@/components/glass";
import { DroppableTaskGroup } from "@/components/tasks/DroppableTaskGroup";
import { ProjectFormDialog } from "@/components/tasks/ProjectFormDialog";
import { TaskListRow } from "@/components/tasks/TaskListRow";
import { positionForIndex } from "@/lib/tasks/calc/ordering";
import { isRecentlyCompleted, isTopLevelTask } from "@/lib/tasks/calc/visibility";
import type { Project } from "@/lib/tasks/projects/queries";
import type { Task, TaskTag } from "@/lib/tasks/queries";
import type { Tag } from "@/lib/tasks/tags/queries";
import { useTaskDndSensors } from "@/lib/tasks/useTaskDndSensors";
import { useUpdateTaskPosition } from "@/lib/tasks/useTasksQuery";

const NO_PROJECT_GROUP = "none";

function containerId(groupKey: string): string {
  return `project:${groupKey}`;
}

type ProjectGroupSectionProps = {
  groupKey: string;
  name: string;
  color?: string;
  /** Set only for a real project group — "Bez projektu" has nothing to edit/archive/delete. */
  project?: Project;
  openTasks: Task[];
  doneTasks: Task[];
  allTasks: Task[];
  projects: Project[];
  tags: Tag[];
  taskTags: TaskTag[];
};

function ProjectGroupSection({
  groupKey,
  name,
  color,
  project,
  openTasks,
  doneTasks,
  allTasks,
  projects,
  tags,
  taskTags,
}: ProjectGroupSectionProps) {
  const heading = (
    <>
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: color ?? "var(--text-disabled)" }} />
      <h3 className="text-sm font-semibold text-text-primary">{name}</h3>
    </>
  );

  return (
    <section>
      <div className="mb-2 flex items-center gap-2">
        {project ? (
          <ProjectFormDialog project={project} trigger={<button type="button" className="flex items-center gap-2">{heading}</button>} />
        ) : (
          heading
        )}
        <span className="tabular-nums text-[11.5px] text-text-muted">{openTasks.length}</span>
      </div>

      <DroppableTaskGroup id={containerId(groupKey)} taskIds={openTasks.map((task) => task.id)}>
        <GlassList className="rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1">
          {openTasks.map((task) => (
            <TaskListRow key={task.id} task={task} allTasks={allTasks} projects={projects} tags={tags} taskTags={taskTags} />
          ))}
        </GlassList>
      </DroppableTaskGroup>

      {doneTasks.length > 0 && (
        <details className="group mt-1.5">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3 transition-transform group-open:rotate-90" aria-hidden />
            Hotové (posledných 7 dní)
            <span className="tabular-nums text-text-muted">{doneTasks.length}</span>
          </summary>
          <GlassList className="mt-1.5 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1">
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
    </section>
  );
}

type TaskProjectsViewProps = {
  tasks: Task[];
  allTasks: Task[];
  /** Full project list (incl. archived) — a task kept in an archived project still groups under its name. */
  projects: Project[];
  tags: Tag[];
  taskTags: TaskTag[];
  todayISO: string;
};

export function TaskProjectsView({ tasks, allTasks, projects, tags, taskTags, todayISO }: TaskProjectsViewProps) {
  const sensors = useTaskDndSensors();
  const { mutate } = useUpdateTaskPosition();

  const topLevel = tasks.filter(isTopLevelTask);
  const sort = (a: Task, b: Task) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0);
  const isDoneRecent = (task: Task) =>
    task.status === "done" && task.completed_at !== null && isRecentlyCompleted(task.completed_at, todayISO);

  const projectIdsWithTasks = new Set(topLevel.map((task) => task.project_id).filter((id): id is string => id !== null));
  const visibleProjects = projects.filter((project) => !project.archived || projectIdsWithTasks.has(project.id));

  const groupKeys = [...visibleProjects.map((project) => project.id), NO_PROJECT_GROUP];
  const groupTasks: Record<string, Task[]> = {};
  for (const key of groupKeys) groupTasks[key] = [];
  for (const task of topLevel) {
    const key = task.project_id ?? NO_PROJECT_GROUP;
    if (groupTasks[key]) groupTasks[key].push(task);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeTask = topLevel.find((task) => task.id === active.id && task.status !== "done");
    if (!activeTask) return;

    const overId = String(over.id);
    const targetKey = overId.startsWith("project:")
      ? overId.slice("project:".length)
      : groupKeys.find((key) => groupTasks[key].some((task) => task.id === overId));
    if (!targetKey) return;

    const openSiblings = groupTasks[targetKey].filter((task) => task.status !== "done" && task.id !== activeTask.id).sort(sort);
    const overIndex = openSiblings.findIndex((task) => task.id === overId);
    const targetIndex = overIndex === -1 ? openSiblings.length : overIndex;
    const newPosition = positionForIndex(openSiblings.map((task) => task.position), targetIndex);
    const newProjectId = targetKey === NO_PROJECT_GROUP ? null : targetKey;

    mutate({ id: activeTask.id, position: newPosition, projectId: newProjectId });
  }

  return (
    // Explicit id — see TaskKanbanView.tsx for why (dnd-kit SSR hydration mismatch otherwise).
    <DndContext id="task-projekty" sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="flex flex-col gap-6">
        {visibleProjects.map((project) => {
          const all = groupTasks[project.id] ?? [];
          return (
            <ProjectGroupSection
              key={project.id}
              groupKey={project.id}
              name={project.name}
              color={project.color}
              project={project}
              openTasks={all.filter((task) => task.status !== "done").sort(sort)}
              doneTasks={all.filter(isDoneRecent).sort((a, b) => (b.completed_at! < a.completed_at! ? -1 : 1))}
              allTasks={allTasks}
              projects={projects}
              tags={tags}
              taskTags={taskTags}
            />
          );
        })}

        <ProjectGroupSection
          groupKey={NO_PROJECT_GROUP}
          name="Bez projektu"
          openTasks={(groupTasks[NO_PROJECT_GROUP] ?? []).filter((task) => task.status !== "done").sort(sort)}
          doneTasks={(groupTasks[NO_PROJECT_GROUP] ?? [])
            .filter(isDoneRecent)
            .sort((a, b) => (b.completed_at! < a.completed_at! ? -1 : 1))}
          allTasks={allTasks}
          projects={projects}
          tags={tags}
          taskTags={taskTags}
        />
      </div>
    </DndContext>
  );
}
