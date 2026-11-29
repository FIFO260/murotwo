"use client";

import { Pencil, Tag, Trash2 } from "lucide-react";

import { CategoryForm } from "@/components/finance/CategoryForm";
import { CategoryIcon } from "@/components/finance/CategoryIcon";
import { EmptyState, GlassButton, GlassCard, GlassList, GlassListRow } from "@/components/glass";
import { deleteCategory, seedDefaultCategories } from "@/lib/finance/categories/actions";
import type { Category } from "@/lib/finance/categories/queries";
import type { CategoryKind } from "@/lib/finance/categories/schemas";
import { useServerAction } from "@/lib/hooks/useServerAction";

function CategoryRow({
  category,
  categories,
  depth,
}: {
  category: Category;
  categories: Category[];
  depth: number;
}) {
  const remove = useServerAction(deleteCategory, { successMessage: "Kategória zmazaná." });

  return (
    <GlassListRow leading={<CategoryIcon name={category.icon} color={category.color} />}
      style={{ paddingLeft: `${0.5 + depth * 1.5}rem` }}
      trailing={
        <div className="flex items-center gap-1">
          <CategoryForm
            categories={categories}
            category={category}
            trigger={
              <GlassButton variant="icon" aria-label="Upraviť kategóriu">
                <Pencil className="size-4" />
              </GlassButton>
            }
          />
          <GlassButton
            variant="icon"
            aria-label="Zmazať kategóriu"
            disabled={remove.isPending}
            onClick={() => remove.run({ id: category.id })}
          >
            <Trash2 className="size-4" />
          </GlassButton>
        </div>
      }
    >
      {category.name}
    </GlassListRow>
  );
}

/**
 * Parents first, each followed by its children (indented by depth). Flat `<li>` rows: wrapping a parent and its
 * children in a `<div>` put non-`<li>` elements straight inside the `<ul>` (axe "list", F7 block A).
 */
function treeRows(
  categories: Category[],
  parentId: string | null = null,
  depth = 0,
): { category: Category; depth: number }[] {
  return categories
    .filter((category) => category.parent_id === parentId)
    .flatMap((category) => [{ category, depth }, ...treeRows(categories, category.id, depth + 1)]);
}

export function CategoriesList({ categories, kind }: { categories: Category[]; kind: CategoryKind }) {
  const seed = useServerAction(seedDefaultCategories, { successMessage: "Predvolené kategórie načítané." });
  const kindCategories = categories.filter((category) => category.kind === kind);

  if (categories.length === 0) {
    return (
      <GlassCard>
        <EmptyState
          icon={Tag}
          title="Žiadne kategórie"
          description="Načítaj predvolené slovenské kategórie, alebo si pridaj vlastné."
          action={
            <GlassButton variant="secondary" disabled={seed.isPending} onClick={() => seed.run()}>
              {seed.isPending ? "Načítavam…" : "Načítať predvolené kategórie"}
            </GlassButton>
          }
        />
      </GlassCard>
    );
  }

  if (kindCategories.length === 0) {
    return (
      <GlassCard>
        <EmptyState icon={Tag} title="Žiadne kategórie v tejto skupine" />
      </GlassCard>
    );
  }

  return (
    <GlassCard>
      <GlassList>
        {treeRows(kindCategories).map(({ category, depth }) => (
          <CategoryRow key={category.id} category={category} categories={kindCategories} depth={depth} />
        ))}
      </GlassList>
    </GlassCard>
  );
}
