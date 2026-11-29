import { describe, expect, it } from "vitest";

import { getValidParentOptions, sortCategoriesHierarchically } from "@/lib/finance/categories/helpers";
import type { Category } from "@/lib/finance/categories/queries";

function category(overrides: Partial<Category> & { id: string }): Category {
  return {
    user_id: "user-1",
    name: overrides.id,
    kind: "expense",
    parent_id: null,
    icon: "Home",
    color: "#60a5fa",
    sort: 0,
    system_key: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("getValidParentOptions", () => {
  const income = category({ id: "mzda", kind: "income" });
  const bydlenie = category({ id: "bydlenie", kind: "expense" });
  const najom = category({ id: "najom", kind: "expense", parent_id: "bydlenie" });
  const energieDetail = category({ id: "energie-detail", kind: "expense", parent_id: "najom" });
  const doprava = category({ id: "doprava", kind: "expense" });

  const all = [income, bydlenie, najom, energieDetail, doprava];

  it("only returns categories of the matching kind", () => {
    const options = getValidParentOptions(all, "expense");
    expect(options).not.toContain(income);
    expect(options).toEqual(expect.arrayContaining([bydlenie, najom, energieDetail, doprava]));
  });

  it("excludes the category itself when editing", () => {
    const options = getValidParentOptions(all, "expense", "bydlenie");
    expect(options.find((c) => c.id === "bydlenie")).toBeUndefined();
  });

  it("excludes descendants to prevent a cycle", () => {
    const options = getValidParentOptions(all, "expense", "bydlenie");
    expect(options.find((c) => c.id === "najom")).toBeUndefined();
    expect(options.find((c) => c.id === "energie-detail")).toBeUndefined();
    expect(options.find((c) => c.id === "doprava")).toBeDefined();
  });

  it("returns all same-kind categories when not editing anything", () => {
    const options = getValidParentOptions(all, "expense");
    expect(options).toHaveLength(4);
  });
});

describe("sortCategoriesHierarchically", () => {
  it("places each child immediately after its parent, depth-first", () => {
    const jedlo = category({ id: "jedlo" });
    const potraviny = category({ id: "potraviny", parent_id: "jedlo" });
    const restauracie = category({ id: "restauracie", parent_id: "jedlo" });
    const doprava = category({ id: "doprava" });
    const palivo = category({ id: "palivo", parent_id: "doprava" });

    // Deliberately out of hierarchical order, as a flat query result would be.
    const flat = [doprava, jedlo, palivo, potraviny, restauracie];

    const result = sortCategoriesHierarchically(flat);
    expect(result.map((entry) => entry.category.id)).toEqual([
      "doprava",
      "palivo",
      "jedlo",
      "potraviny",
      "restauracie",
    ]);
  });

  it("assigns increasing depth to nested children", () => {
    const top = category({ id: "top" });
    const mid = category({ id: "mid", parent_id: "top" });
    const leaf = category({ id: "leaf", parent_id: "mid" });

    const result = sortCategoriesHierarchically([top, mid, leaf]);
    expect(result.map((entry) => entry.depth)).toEqual([0, 1, 2]);
  });

  it("returns an empty array for no categories", () => {
    expect(sortCategoriesHierarchically([])).toEqual([]);
  });
});
