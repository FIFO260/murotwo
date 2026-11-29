"use client";

import { Plus } from "lucide-react";
import { useRef, useState } from "react";

import { GlassButton, GlassTabsContent } from "@/components/glass";
import { useRegisterCreateAction } from "@/components/layout/CreateActionProvider";
import { ProjectFormDialog } from "@/components/tasks/ProjectFormDialog";
import { TaskFormSheet } from "@/components/tasks/TaskFormSheet";
import { TaskKanbanView } from "@/components/tasks/TaskKanbanView";
import { TaskListView } from "@/components/tasks/TaskListView";
import { TaskProjectsView } from "@/components/tasks/TaskProjectsView";
import { TaskRecurringView } from "@/components/tasks/TaskRecurringView";
import { TasksQueryProvider } from "@/components/tasks/TasksQueryProvider";
import { ViewSwitcher, ViewTabs } from "@/components/tasks/ViewSwitcher";
import type { Project } from "@/lib/tasks/projects/queries";
import type { Task, TaskTag } from "@/lib/tasks/queries";
import type { Tag } from "@/lib/tasks/tags/queries";
import { useTasksQuery } from "@/lib/tasks/useTasksQuery";
import type { TasksView } from "@/lib/tasks/view";

type TasksBoardProps = {
  initialTasks: Task[];
  /** Full list including archived — Projekty needs it, the other views/forms only offer active ones. */
  allProjects: Project[];
  tags: Tag[];
  taskTags: TaskTag[];
  initialView: TasksView;
  todayISO: string;
};

function TasksBoardInner({ initialTasks, allProjects, tags, taskTags, initialView, todayISO }: TasksBoardProps) {
  const [view, setView] = useState<TasksView>(initialView);
  const { data: tasks } = useTasksQuery(initialTasks);
  const activeProjects = allProjects.filter((project) => !project.archived);
  // The page's "+" (Fab / header) opens the same new-task sheet as this page's own button.
  const newTaskRef = useRef<HTMLButtonElement>(null);
  useRegisterCreateAction("Nová úloha", () => newTaskRef.current?.click());

  return (
    <ViewTabs value={view} onChange={setView}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ViewSwitcher />
          <div className="flex gap-2">
            {view === "projekty" && (
              <ProjectFormDialog
                trigger={
                  <GlassButton variant="secondary">
                    <Plus className="size-4" />
                    Nový projekt
                  </GlassButton>
                }
              />
            )}
            <TaskFormSheet
              allTasks={tasks}
              projects={activeProjects}
              tags={tags}
              taskTags={taskTags}
              trigger={
                <GlassButton ref={newTaskRef} variant="primary">
                  <Plus className="size-4" />
                  Nová úloha
                </GlassButton>
              }
            />
          </div>
        </div>

        {/* Radix renders only the active panel, as the conditionals here used to. */}
        <GlassTabsContent value="zoznam">
          <TaskListView
            tasks={tasks}
            allTasks={tasks}
            projects={activeProjects}
            tags={tags}
            taskTags={taskTags}
            todayISO={todayISO}
          />
        </GlassTabsContent>
        <GlassTabsContent value="kanban">
          <TaskKanbanView
            tasks={tasks}
            allTasks={tasks}
            projects={activeProjects}
            tags={tags}
            taskTags={taskTags}
            todayISO={todayISO}
          />
        </GlassTabsContent>
        <GlassTabsContent value="projekty">
          <TaskProjectsView
            tasks={tasks}
            allTasks={tasks}
            projects={allProjects}
            tags={tags}
            taskTags={taskTags}
            todayISO={todayISO}
          />
        </GlassTabsContent>
        <GlassTabsContent value="opakovane">
          <TaskRecurringView
            tasks={tasks}
            allTasks={tasks}
            projects={activeProjects}
            tags={tags}
            taskTags={taskTags}
          />
        </GlassTabsContent>
      </div>
    </ViewTabs>
  );
}

export function TasksBoard(props: TasksBoardProps) {
  return (
    <TasksQueryProvider>
      <TasksBoardInner {...props} />
    </TasksQueryProvider>
  );
}
