"use client";

import { useState } from "react";
import { Controller } from "react-hook-form";
import ReactMarkdown from "react-markdown";
import type { ReactNode } from "react";

import {
  GlassButton,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
  GlassSheet,
  GlassSheetClose,
  GlassSheetContent,
  GlassSheetDescription,
  GlassSheetTitle,
  GlassSheetTrigger,
} from "@/components/glass";
import { PRIORITY_CLASSES, PRIORITY_LABELS } from "@/components/tasks/PriorityBadge";
import { RecurrencePicker } from "@/components/recurrence/RecurrencePicker";
import { SubtaskChecklist } from "@/components/tasks/SubtaskChecklist";
import { TagPicker } from "@/components/tasks/TagPicker";
import { useFormDialog } from "@/lib/hooks/useFormDialog";
import { useServerAction } from "@/lib/hooks/useServerAction";
import type { Project } from "@/lib/tasks/projects/queries";
import { createTask, deleteTask, updateTask } from "@/lib/tasks/actions";
import type { Task, TaskTag } from "@/lib/tasks/queries";
import {
  createTaskSchema,
  type CreateTaskInput,
  type NonTerminalTaskStatus,
  type TaskPriority,
} from "@/lib/tasks/schemas";
import type { Tag } from "@/lib/tasks/tags/queries";
import { cn } from "@/lib/utils";

const NO_PROJECT = "none";
const PRIORITIES: TaskPriority[] = ["P1", "P2", "P3", "P4"];
const STATUS_LABELS: Record<NonTerminalTaskStatus, string> = { todo: "Na urobenie", in_progress: "Rozpracované" };

type TaskFormSheetProps = {
  trigger: ReactNode;
  task?: Task;
  allTasks: Task[];
  projects: Project[];
  tags: Tag[];
  taskTags: TaskTag[];
};

export function TaskFormSheet({ trigger, task, allTasks, projects, tags, taskTags }: TaskFormSheetProps) {
  const isEdit = Boolean(task);
  const [showPreview, setShowPreview] = useState(false);
  // Deleting is irreversible (and cascades to subtasks) with no undo path
  // — found by /impeccable critique as a P1 gap. A second click within
  // the same open sheet is the guard; closing the sheet resets it so a
  // later open never starts pre-armed.
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Kept outside react-hook-form on purpose: zodResolver(createTaskSchema)
  // strips any field the schema doesn't declare before it reaches
  // onSubmit, and this field only exists for edits, never creates — see
  // nonTerminalTaskStatusSchema's comment in lib/tasks/schemas.ts.
  const canEditStatus = isEdit && task!.status !== "done";
  const [status, setStatus] = useState<NonTerminalTaskStatus>(
    canEditStatus ? (task!.status as NonTerminalTaskStatus) : "todo",
  );

  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<CreateTaskInput>({
    schema: createTaskSchema,
    defaultValues: task
      ? {
          title: task.title,
          description: task.description ?? undefined,
          priority: task.priority as TaskPriority,
          dueDate: task.due_date ?? undefined,
          dueTime: task.due_time ?? undefined,
          projectId: task.project_id ?? undefined,
          rrule: task.rrule ?? undefined,
        }
      : { priority: "P4" },
    action: task
      ? (input) => updateTask({ ...input, id: task.id, ...(canEditStatus ? { status } : {}) })
      : createTask,
  });

  const { run: runDelete } = useServerAction(deleteTask, { onSuccess: () => setOpen(false) });

  function handleOpenChange(value: boolean) {
    setOpen(value);
    if (!value) setConfirmingDelete(false);
  }

  const description = form.watch("description") ?? "";
  const subtasks = task ? allTasks.filter((t) => t.parent_id === task.id) : [];
  const currentTagIds = task ? taskTags.filter((tt) => tt.task_id === task.id).map((tt) => tt.tag_id) : [];

  return (
    <GlassSheet open={open} onOpenChange={handleOpenChange}>
      <GlassSheetTrigger asChild>{trigger}</GlassSheetTrigger>
      <GlassSheetContent side="right" className="flex flex-col gap-4 overflow-y-auto">
        <GlassSheetTitle className="font-display text-lg font-semibold">
          {isEdit ? task!.title : "Nová úloha"}
        </GlassSheetTitle>
        <GlassSheetDescription className="sr-only">
          {isEdit ? "Upraviť úlohu" : "Vytvoriť novú úlohu"}
        </GlassSheetDescription>

        <form onSubmit={onSubmit} className="flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="task-title" className="text-sm text-text-secondary">
              Názov
            </label>
            <GlassInput id="task-title" {...form.register("title")} />
            {form.formState.errors.title && (
              <p className="text-sm text-negative">{form.formState.errors.title.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <label htmlFor="task-description" className="text-sm text-text-secondary">
                Popis (markdown)
              </label>
              <div className="inline-flex gap-1 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setShowPreview(false)}
                  className={cn("rounded-md px-2 py-0.5", !showPreview ? "bg-[var(--glass-subtle-bg)] text-text-secondary" : "text-text-muted")}
                >
                  Upraviť
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreview(true)}
                  className={cn("rounded-md px-2 py-0.5", showPreview ? "bg-[var(--glass-subtle-bg)] text-text-secondary" : "text-text-muted")}
                >
                  Náhľad
                </button>
              </div>
            </div>
            {showPreview ? (
              <div
                className={cn(
                  "min-h-16 rounded-glass-sm bg-[var(--glass-subtle-bg)] px-3 py-2 text-sm text-text-secondary",
                  "[&_p]:mb-2 [&_p:last-child]:mb-0 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5",
                  "[&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-semibold [&_strong]:text-text-primary",
                  "[&_a]:text-accent [&_a]:underline",
                )}
              >
                <ReactMarkdown>{description || "_Žiadny popis._"}</ReactMarkdown>
              </div>
            ) : (
              <textarea
                id="task-description"
                {...form.register("description")}
                rows={4}
                className="w-full resize-y rounded-glass-sm border border-white/10 bg-[var(--glass-subtle-bg)] px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
              />
            )}
          </div>

          {canEditStatus && (
            <div className="flex flex-col gap-1">
              <label htmlFor="task-status" className="text-sm text-text-secondary">
                Stav
              </label>
              {/* Keyboard-reachable alternative to Kanban's drag-to-move — found
                  by /impeccable audit as a P0 (arrow-key cross-column drag
                  didn't work). "Hotovo" is deliberately absent: completing
                  always goes through the checkbox's idempotent-recurrence path. */}
              <GlassSelect value={status} onValueChange={(value) => setStatus(value as NonTerminalTaskStatus)}>
                <GlassSelectTrigger id="task-status">
                  <GlassSelectValue />
                </GlassSelectTrigger>
                <GlassSelectContent>
                  {(Object.keys(STATUS_LABELS) as NonTerminalTaskStatus[]).map((value) => (
                    <GlassSelectItem key={value} value={value}>
                      {STATUS_LABELS[value]}
                    </GlassSelectItem>
                  ))}
                </GlassSelectContent>
              </GlassSelect>
            </div>
          )}

          <div className="flex gap-4">
            <div className="flex flex-1 flex-col gap-1">
              <label className="text-sm text-text-secondary">Priorita</label>
              <Controller
                control={form.control}
                name="priority"
                render={({ field }) => (
                  <div className="flex gap-1.5">
                    {PRIORITIES.map((priority) => (
                      <button
                        key={priority}
                        type="button"
                        onClick={() => field.onChange(priority)}
                        className={cn(
                          "flex-1 rounded-glass-sm py-1.5 text-xs font-semibold",
                          field.value === priority ? PRIORITY_CLASSES[priority] : "bg-[var(--glass-subtle-bg)] text-text-muted",
                        )}
                      >
                        {PRIORITY_LABELS[priority]}
                      </button>
                    ))}
                  </div>
                )}
              />
            </div>
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="task-project" className="text-sm text-text-secondary">
                Projekt
              </label>
              <Controller
                control={form.control}
                name="projectId"
                render={({ field }) => (
                  <GlassSelect
                    value={field.value ?? NO_PROJECT}
                    onValueChange={(value) => field.onChange(value === NO_PROJECT ? undefined : value)}
                  >
                    <GlassSelectTrigger id="task-project">
                      <GlassSelectValue />
                    </GlassSelectTrigger>
                    <GlassSelectContent>
                      <GlassSelectItem value={NO_PROJECT}>Bez projektu</GlassSelectItem>
                      {projects.map((project) => (
                        <GlassSelectItem key={project.id} value={project.id}>
                          {project.name}
                        </GlassSelectItem>
                      ))}
                    </GlassSelectContent>
                  </GlassSelect>
                )}
              />
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="task-due-date" className="text-sm text-text-secondary">
                Termín
              </label>
              <GlassInput id="task-due-date" type="date" {...form.register("dueDate")} />
            </div>
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="task-due-time" className="text-sm text-text-secondary">
                Čas (voliteľné)
              </label>
              <GlassInput id="task-due-time" type="time" {...form.register("dueTime")} />
            </div>
          </div>

          {!isEdit && (
            <div className="flex flex-col gap-1">
              <label className="text-sm text-text-secondary">Štítky</label>
              <Controller
                control={form.control}
                name="tagIds"
                render={({ field }) => (
                  <TagPicker tags={tags} selectedTagIds={field.value ?? []} onChange={field.onChange} />
                )}
              />
            </div>
          )}
          {isEdit && (
            <div className="flex flex-col gap-1">
              <label className="text-sm text-text-secondary">Štítky</label>
              <TagPicker tags={tags} selectedTagIds={currentTagIds} taskId={task!.id} />
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label htmlFor="task-rrule" className="text-sm text-text-secondary">
              Opakovanie
            </label>
            <RecurrencePicker control={form.control} name="rrule" triggerId="task-rrule" />
          </div>

          {isEdit && <SubtaskChecklist parentId={task!.id} subtasks={subtasks} />}

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <div className="mt-2 flex items-center justify-between gap-2">
            {isEdit ? (
              <GlassButton
                type="button"
                variant="ghost"
                onClick={() => {
                  if (confirmingDelete) runDelete({ id: task!.id });
                  else setConfirmingDelete(true);
                }}
                onBlur={() => setConfirmingDelete(false)}
                className={cn("text-negative", confirmingDelete && "font-semibold")}
              >
                {confirmingDelete ? "Naozaj zmazať?" : "Zmazať"}
              </GlassButton>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <GlassSheetClose asChild>
                <GlassButton type="button" variant="ghost">
                  Zrušiť
                </GlassButton>
              </GlassSheetClose>
              <GlassButton type="submit" variant="primary" disabled={isPending}>
                {isPending ? "Ukladám…" : isEdit ? "Uložiť" : "Vytvoriť úlohu"}
              </GlassButton>
            </div>
          </div>
        </form>
      </GlassSheetContent>
    </GlassSheet>
  );
}
