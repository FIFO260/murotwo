import { describe, expect, it } from "vitest";

import { DEFAULT_CATEGORIES } from "@/lib/finance/categories/default-categories";

describe("DEFAULT_CATEGORIES", () => {
  it("has unique keys", () => {
    const keys = DEFAULT_CATEGORIES.map((category) => category.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("has no duplicate (kind, name) pairs", () => {
    const pairs = DEFAULT_CATEGORIES.map((category) => `${category.kind}:${category.name}`);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it("resolves every parentKey to an entry of the same kind", () => {
    const byKey = new Map(DEFAULT_CATEGORIES.map((category) => [category.key, category]));

    for (const category of DEFAULT_CATEGORIES) {
      if (!category.parentKey) continue;
      const parent = byKey.get(category.parentKey);
      expect(parent, `parentKey "${category.parentKey}" for "${category.key}" must exist`).toBeDefined();
      expect(parent?.kind).toBe(category.kind);
    }
  });

  it("has a valid hex color on every entry", () => {
    for (const category of DEFAULT_CATEGORIES) {
      expect(category.color, `color for "${category.key}"`).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("includes at least one income and one expense category", () => {
    expect(DEFAULT_CATEGORIES.some((category) => category.kind === "income")).toBe(true);
    expect(DEFAULT_CATEGORIES.some((category) => category.kind === "expense")).toBe(true);
  });
});
