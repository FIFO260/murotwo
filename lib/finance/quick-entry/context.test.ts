import { describe, expect, it } from "vitest";

import type { Category } from "@/lib/finance/categories/queries";
import { buildQuickEntryContext, categoryOptions } from "@/lib/finance/quick-entry/context";
import type { HistoryEntry } from "@/lib/finance/quick-entry/suggest";

const TODAY = "2026-11-24";

function category(id: string, name: string, kind: "expense" | "income", parentId: string | null = null): Category {
  return {
    id,
    name,
    kind,
    parent_id: parentId,
    icon: "tag",
    color: "#000000",
    sort: 0,
    system_key: null,
    user_id: "u",
    created_at: "",
    updated_at: "",
  };
}

function entry(overrides: Partial<HistoryEntry>): HistoryEntry {
  return {
    date: TODAY,
    amountCents: -1000,
    counterparty: "Lidl",
    description: null,
    categoryId: "groceries",
    accountId: "checking",
    transferGroupId: null,
    source: "manual",
    createdAt: "2026-11-24T10:00:00Z",
    ...overrides,
  };
}

const categories = [
  category("food", "Jedlo", "expense"),
  category("groceries", "Potraviny", "expense", "food"),
  category("fun", "Zábava", "expense"),
  category("salary", "Mzda", "income"),
];

describe("categoryOptions", () => {
  it("labels children with their parent path, parents first", () => {
    expect(categoryOptions(categories)).toEqual([
      { id: "food", label: "Jedlo", kind: "expense" },
      { id: "groceries", label: "Jedlo › Potraviny", kind: "expense" },
      { id: "fun", label: "Zábava", kind: "expense" },
      { id: "salary", label: "Mzda", kind: "income" },
    ]);
  });
});

describe("buildQuickEntryContext", () => {
  const accounts = [
    { id: "checking", name: "ČSOB bežný", type: "checking", archived: false },
    { id: "old", name: "Starý", type: "cash", archived: true },
  ];

  it("offers only active accounts and keeps the history out of the result", () => {
    const context = buildQuickEntryContext([entry({})], accounts, categories, TODAY);
    expect(context.accounts).toEqual([{ id: "checking", name: "ČSOB bežný" }]);
    expect(context.todayISO).toBe(TODAY);
    expect(Object.keys(context).sort()).toEqual(
      ["accounts", "categories", "defaultAccountId", "repeats", "suggestions", "todayISO"].sort(),
    );
    expect(context.defaultAccountId).toBe("checking");
  });

  it("drops a category that no longer exists instead of preselecting it", () => {
    const context = buildQuickEntryContext([entry({ categoryId: "deleted" })], accounts, categories, TODAY);
    expect(context.suggestions[0].categoryId).toBeNull();
    expect(context.repeats[0].categoryId).toBeNull();
  });

  it("leaves out repeat chips on an archived account", () => {
    const context = buildQuickEntryContext(
      [entry({ accountId: "old" }), entry({ counterparty: "Bolt", accountId: "checking" })],
      accounts,
      categories,
      TODAY,
    );
    expect(context.repeats.map((r) => r.label)).toEqual(["Bolt"]);
  });

  it("caps the repeat row at four chips", () => {
    const history = ["A", "B", "C", "D", "E", "F"].map((name) => entry({ counterparty: `Obchod ${name}` }));
    expect(buildQuickEntryContext(history, accounts, categories, TODAY).repeats).toHaveLength(4);
  });
});
