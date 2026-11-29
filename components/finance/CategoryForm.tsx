"use client";

import { Controller } from "react-hook-form";
import type { ReactNode } from "react";

import {
  GlassButton,
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { createCategory, updateCategory } from "@/lib/finance/categories/actions";
import { getValidParentOptions } from "@/lib/finance/categories/helpers";
import { CATEGORY_ICON_NAMES, resolveCategoryIcon } from "@/lib/finance/categories/icons";
import { CATEGORY_KIND_LABELS } from "@/lib/finance/categories/labels";
import type { Category } from "@/lib/finance/categories/queries";
import { createCategorySchema, type CategoryKind, type CreateCategoryInput } from "@/lib/finance/categories/schemas";
import { useFormDialog } from "@/lib/hooks/useFormDialog";

const NO_PARENT = "none";

type CategoryFormProps = {
  trigger: ReactNode;
  categories: Category[];
  category?: Category;
  /** Fixed kind for a new category created from a kind-filtered tab. */
  defaultKind?: CategoryKind;
};

export function CategoryForm({ trigger, categories, category, defaultKind }: CategoryFormProps) {
  const isEdit = Boolean(category);
  const kind = (category?.kind as CategoryKind | undefined) ?? defaultKind ?? "expense";

  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<CreateCategoryInput>({
    schema: createCategorySchema,
    defaultValues: category
      ? {
          name: category.name,
          kind,
          parentId: category.parent_id ?? undefined,
          icon: category.icon,
          color: category.color,
          sort: category.sort,
        }
      : { kind, icon: "Tag", color: "#60a5fa", sort: 0 },
    action: category ? (input) => updateCategory({ ...input, id: category.id }) : createCategory,
  });

  const parentOptions = getValidParentOptions(categories, kind, category?.id);

  return (
    <GlassDialog open={open} onOpenChange={setOpen}>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {isEdit ? "Upraviť kategóriu" : "Nová kategória"}
        </GlassDialogTitle>
        <GlassDialogDescription className="text-sm text-text-muted">
          {CATEGORY_KIND_LABELS[kind]}
          {isEdit ? " — typ sa po vytvorení nemení." : ""}
        </GlassDialogDescription>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="category-name" className="text-sm text-text-secondary">
              Názov
            </label>
            <GlassInput id="category-name" {...form.register("name")} />
            {form.formState.errors.name && (
              <p className="text-sm text-negative">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="category-parent" className="text-sm text-text-secondary">
              Nadradená kategória (nepovinné)
            </label>
            <Controller
              control={form.control}
              name="parentId"
              render={({ field }) => (
                <GlassSelect
                  value={field.value ?? NO_PARENT}
                  onValueChange={(value) => field.onChange(value === NO_PARENT ? undefined : value)}
                >
                  <GlassSelectTrigger id="category-parent">
                    <GlassSelectValue />
                  </GlassSelectTrigger>
                  <GlassSelectContent>
                    <GlassSelectItem value={NO_PARENT}>Žiadna</GlassSelectItem>
                    {parentOptions.map((option) => (
                      <GlassSelectItem key={option.id} value={option.id}>
                        {option.name}
                      </GlassSelectItem>
                    ))}
                  </GlassSelectContent>
                </GlassSelect>
              )}
            />
          </div>

          <div className="flex gap-4">
            <div className="flex flex-1 flex-col gap-1">
              <label htmlFor="category-icon" className="text-sm text-text-secondary">
                Ikona
              </label>
              <Controller
                control={form.control}
                name="icon"
                render={({ field }) => {
                  const Icon = resolveCategoryIcon(field.value);
                  return (
                    <GlassSelect value={field.value} onValueChange={field.onChange}>
                      <GlassSelectTrigger id="category-icon">
                        <Icon className="size-4" />
                        <GlassSelectValue />
                      </GlassSelectTrigger>
                      <GlassSelectContent>
                        {CATEGORY_ICON_NAMES.map((name) => {
                          const OptionIcon = resolveCategoryIcon(name);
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
              <label htmlFor="category-color" className="text-sm text-text-secondary">
                Farba
              </label>
              <input
                id="category-color"
                type="color"
                className="h-10 w-14 cursor-pointer rounded-glass-sm border border-white/10 bg-transparent"
                {...form.register("color")}
              />
            </div>
          </div>

          {serverError && <p className="text-sm text-negative">{serverError}</p>}

          <GlassButton type="submit" variant="primary" disabled={isPending}>
            {isPending ? "Ukladám…" : isEdit ? "Uložiť" : "Vytvoriť kategóriu"}
          </GlassButton>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
