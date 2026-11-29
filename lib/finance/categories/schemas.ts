import { z } from "zod";

export const categoryKindSchema = z.enum(["income", "expense"]);
export type CategoryKind = z.infer<typeof categoryKindSchema>;

export const createCategorySchema = z.object({
  name: z.string().min(1, { error: "Zadaj názov kategórie." }),
  kind: categoryKindSchema,
  parentId: z.uuid().optional(),
  icon: z.string().min(1, { error: "Vyber ikonu." }),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, { error: "Farba musí byť platný hex kód, napr. #34d399." }),
  sort: z.number().int().default(0),
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

// `kind` is immutable after creation — see lib/finance/categories/actions.ts.
export const updateCategorySchema = createCategorySchema.omit({ kind: true }).extend({
  id: z.uuid(),
});
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const deleteCategorySchema = z.object({ id: z.uuid() });
export type DeleteCategoryInput = z.infer<typeof deleteCategorySchema>;
