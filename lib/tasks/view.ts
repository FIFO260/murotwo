export type TasksView = "zoznam" | "kanban" | "projekty" | "opakovane";

export const TASKS_VIEW_COOKIE = "tasks-view";
export const TASKS_VIEWS: TasksView[] = ["zoznam", "kanban", "projekty", "opakovane"];
export const DEFAULT_TASKS_VIEW: TasksView = "zoznam";

export const TASKS_VIEW_LABELS: Record<TasksView, string> = {
  zoznam: "Zoznam",
  kanban: "Kanban",
  projekty: "Projekty",
  opakovane: "Opakované",
};

export function isTasksView(value: string | undefined): value is TasksView {
  return value !== undefined && (TASKS_VIEWS as string[]).includes(value);
}
