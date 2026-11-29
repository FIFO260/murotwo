import { describe, expect, it } from "vitest";

import { categoryBreakdown } from "@/lib/finance/calc/category-breakdown";

const categories = [
  { id: "jedlo", name: "Jedlo", color: "#fb923c" },
  { id: "doprava", name: "Doprava", color: "#f472b6" },
];

describe("categoryBreakdown", () => {
  it("groups expenses by category and computes percent of total", () => {
    const transactions = [
      { amount_cents: -7500, category_id: "jedlo", transfer_group_id: null },
      { amount_cents: -2500, category_id: "jedlo", transfer_group_id: null },
      { amount_cents: -5000, category_id: "doprava", transfer_group_id: null },
    ];

    const result = categoryBreakdown(transactions, categories);

    expect(result).toEqual([
      { categoryId: "jedlo", name: "Jedlo", color: "#fb923c", amountCents: 10000, percent: 2 / 3 * 100 },
      { categoryId: "doprava", name: "Doprava", color: "#f472b6", amountCents: 5000, percent: 1 / 3 * 100 },
    ]);
  });

  it("excludes income and transfers", () => {
    const transactions = [
      { amount_cents: 245000, category_id: null, transfer_group_id: null },
      { amount_cents: -5000, category_id: "jedlo", transfer_group_id: "group-1" },
      { amount_cents: 5000, category_id: null, transfer_group_id: "group-1" },
      { amount_cents: -1000, category_id: "jedlo", transfer_group_id: null },
    ];

    const result = categoryBreakdown(transactions, categories);
    expect(result).toEqual([{ categoryId: "jedlo", name: "Jedlo", color: "#fb923c", amountCents: 1000, percent: 100 }]);
  });

  it("excludes the Dlhy category (debt transactions aren't spending)", () => {
    const withDebts = [...categories, { id: "dlhy", name: "Dlhy", color: "#000000", system_key: "debts" }];
    const transactions = [
      { amount_cents: -50000, category_id: "dlhy", transfer_group_id: null },
      { amount_cents: -2000, category_id: "jedlo", transfer_group_id: null },
    ];
    expect(categoryBreakdown(transactions, withDebts).map((entry) => entry.categoryId)).toEqual(["jedlo"]);
  });

  it("buckets uncategorized expenses under 'Bez kategórie'", () => {
    const transactions = [{ amount_cents: -1500, category_id: null, transfer_group_id: null }];
    const result = categoryBreakdown(transactions, categories);
    expect(result).toEqual([{ categoryId: null, name: "Bez kategórie", color: "#94a3b8", amountCents: 1500, percent: 100 }]);
  });

  it("returns an empty array when there are no expenses this month", () => {
    expect(categoryBreakdown([], categories)).toEqual([]);
  });
});
