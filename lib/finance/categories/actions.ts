"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_CATEGORIES } from "@/lib/finance/categories/default-categories";
import {
  createCategorySchema,
  deleteCategorySchema,
  updateCategorySchema,
  type CreateCategoryInput,
  type DeleteCategoryInput,
  type UpdateCategoryInput,
} from "@/lib/finance/categories/schemas";

type ActionResult = { error: string | null };

function revalidateCategoryPaths() {
  revalidatePath("/financie/kategorie");
  revalidatePath("/financie/transakcie");
  revalidatePath("/financie/rozpocty");
  revalidatePath("/financie/platby");
  revalidatePath("/financie");
}

export async function createCategory(input: CreateCategoryInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createCategorySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("categories").insert({
    user_id: user.id,
    name: parsed.data.name,
    kind: parsed.data.kind,
    parent_id: parsed.data.parentId ?? null,
    icon: parsed.data.icon,
    color: parsed.data.color,
    sort: parsed.data.sort,
  });

  if (error) return { error: "Kategóriu sa nepodarilo vytvoriť." };

  revalidateCategoryPaths();
  return { error: null };
}

// `kind` is deliberately not editable here: changing it after creation
// would retroactively mislabel the income/expense semantics of every
// transaction already filed under this category.
export async function updateCategory(input: UpdateCategoryInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateCategorySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("categories")
    .update({
      name: parsed.data.name,
      parent_id: parsed.data.parentId ?? null,
      icon: parsed.data.icon,
      color: parsed.data.color,
      sort: parsed.data.sort,
    })
    .eq("id", parsed.data.id);

  if (error) return { error: "Kategóriu sa nepodarilo upraviť." };

  revalidateCategoryPaths();
  return { error: null };
}

export async function deleteCategory(input: DeleteCategoryInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = deleteCategorySchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.from("categories").delete().eq("id", parsed.data.id);

  if (error) {
    if (error.code === "23503") {
      return { error: "Kategóriu používa transakcia, rozpočet alebo opakovaná platba." };
    }
    return { error: "Kategóriu sa nepodarilo zmazať." };
  }

  revalidateCategoryPaths();
  return { error: null };
}

/**
 * Inserts the default category tree for the current user, but only if they
 * have none yet (idempotent — safe to call more than once). Two-phase
 * insert: parents first, capturing their generated ids by seed key, then
 * children with parent_id resolved from that map, since the DB has no
 * notion of the seed file's `key`.
 */
export async function seedDefaultCategories(): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const supabase = await createClient();

  const { count, error: countError } = await supabase
    .from("categories")
    .select("id", { count: "exact", head: true });

  if (countError) return { error: "Nepodarilo sa overiť existujúce kategórie." };
  if ((count ?? 0) > 0) return { error: null };

  const parents = DEFAULT_CATEGORIES.filter((category) => !category.parentKey);
  const children = DEFAULT_CATEGORIES.filter((category) => category.parentKey);

  const { data: insertedParents, error: parentsError } = await supabase
    .from("categories")
    .insert(
      parents.map((category) => ({
        user_id: user.id,
        name: category.name,
        kind: category.kind,
        icon: category.icon,
        color: category.color,
        sort: category.sort,
      })),
    )
    .select("id, name, kind");

  if (parentsError || !insertedParents) {
    return { error: "Predvolené kategórie sa nepodarilo vytvoriť." };
  }

  // Match inserted rows back to seed keys by (name, kind) — unique within
  // DEFAULT_CATEGORIES (tested) and within this single insert batch.
  const idByKey = new Map<string, string>();
  for (const parent of parents) {
    const row = insertedParents.find((inserted) => inserted.name === parent.name && inserted.kind === parent.kind);
    if (row) idByKey.set(parent.key, row.id);
  }

  if (children.length > 0) {
    const { error: childrenError } = await supabase.from("categories").insert(
      children.map((category) => ({
        user_id: user.id,
        name: category.name,
        kind: category.kind,
        parent_id: idByKey.get(category.parentKey!) ?? null,
        icon: category.icon,
        color: category.color,
        sort: category.sort,
      })),
    );

    if (childrenError) return { error: "Predvolené podkategórie sa nepodarilo vytvoriť." };
  }

  revalidateCategoryPaths();
  return { error: null };
}
