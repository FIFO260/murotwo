"use client";

import { Controller } from "react-hook-form";
import type { ReactNode } from "react";

import {
  GlassButton,
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { useFormDialog } from "@/lib/hooks/useFormDialog";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { archiveProject, createProject, deleteProject, updateProject } from "@/lib/tasks/projects/actions";
import { PROJECT_ICON_NAMES, resolveProjectIcon } from "@/lib/tasks/projects/icons";
import type { Project } from "@/lib/tasks/projects/queries";
import { createProjectSchema, type CreateProjectInput } from "@/lib/tasks/projects/schemas";

type ProjectFormDialogProps = {
  trigger: ReactNode;
  project?: Project;
};

export function ProjectFormDialog({ trigger, project }: ProjectFormDialogProps) {
  const isEdit = Boolean(project);

  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<CreateProjectInput>({
    schema: createProjectSchema,
    defaultValues: project
      ? { name: project.name, color: project.color, icon: project.icon }
      // Neutral gray, not a theme-specific accent hex — this is a fixed
      // literal (native <input type="color"> can't resolve a CSS var),
      // and ink-violet's purple looked wrong as the default under any
      // other theme (/impeccable audit P3).
      : { color: "#94a3b8", icon: "Folder" },
    action: project ? (input) => updateProject({ ...input, id: project.id }) : createProject,
  });

  const { run: runArchive } = useServerAction(archiveProject, { onSuccess: () => setOpen(false) });
  const { run: runDelete } = useServerAction(deleteProject, { onSuccess: () => setOpen(false) });

  return (
    <GlassDialog open={open} onOpenChange={setOpen}>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {isEdit ? "Upraviť projekt" : "Nový projekt"}
        </GlassDialogTitle>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="project-name" className="text-sm text-text-secondary">
              Názov
            </label>
            <GlassInput id="project-name" {...form.register("name")} />
            {form.formState.errors.name && (
              <p className="text-sm text-negative">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="flex gap-4">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="project-icon" className="text-sm text-text-secondary">
                Ikona
              </label>
              <Controller
                control={form.control}
                name="icon"
                render={({ field }) => {
                  const Icon = resolveProjectIcon(field.value);
                  return (
                    <GlassSelect value={field.value} onValueChange={field.onChange}>
                      <GlassSelectTrigger id="project-icon">
                        <Icon className="size-4" />
                        <GlassSelectValue />
                      </GlassSelectTrigger>
                      <GlassSelectContent>
                        {PROJECT_ICON_NAMES.map((name) => {
                          const OptionIcon = resolveProjectIcon(name);
                          return (
                            <GlassSelectItem key={name} value={name}>
                              <span className="flex items-center gap-2">
                                <OptionIcon className="size-4" />
                                {name}
                              </span>
                            </GlassSelectItem>
                          );
                        })}
                      </GlassSelectContent>
                    </GlassSelect>
                  );
                }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="project-color" className="text-sm text-text-secondary">
                Farba
              </label>
              <input
                id="project-color"
                type="color"
                className="h-10 w-14 cursor-pointer rounded-glass-sm border border-white/10 bg-transparent"
                {...form.register("color")}
              />
            </div>
          </div>

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <div className="flex items-center justify-between gap-2">
            {isEdit ? (
              <div className="flex gap-2">
                <GlassButton type="button" variant="ghost" onClick={() => runArchive({ id: project!.id })}>
                  Archivovať
                </GlassButton>
                <GlassButton
                  type="button"
                  variant="ghost"
                  onClick={() => runDelete({ id: project!.id })}
                  className="text-negative"
                >
                  Zmazať
                </GlassButton>
              </div>
            ) : (
              <span />
            )}
            <GlassButton type="submit" variant="primary" disabled={isPending}>
              {isPending ? "Ukladám…" : isEdit ? "Uložiť" : "Vytvoriť projekt"}
            </GlassButton>
          </div>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
