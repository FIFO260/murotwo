import { describe, expect, it } from "vitest";

import {
  buildSuggestions,
  defaultAccountId,
  frequentEntries,
  matchSuggestions,
  normalizeCounterparty,
  parseQuickEntryText,
  type HistoryEntry,
} from "@/lib/finance/quick-entry/suggest";

const TODAY = "2026-11-24";
let seq = 0;

function entry(overrides: Partial<HistoryEntry>): HistoryEntry {
  seq += 1;
  return {
    date: TODAY,
    amountCents: -1000,
    counterparty: "Lidl",
    description: null,
    categoryId: "groceries",
    accountId: "checking",
    transferGroupId: null,
    source: "manual",
    createdAt: `2026-11-24T10:00:${String(seq).padStart(2, "0")}Z`,
    ...overrides,
  };
}

describe("normalizeCounterparty", () => {
  it("ignores case, diacritics and spacing", () => {
    expect(normalizeCounterparty("  Kaufland   Žilina ")).toBe("KAUFLAND ZILINA");
  });

  it("drops trailing terminal or branch numbers", () => {
    expect(normalizeCounterparty("LIDL 1234")).toBe("LIDL");
    expect(normalizeCounterparty("Shell 0042 #7")).toBe("SHELL");
  });

  it("keeps digits that are part of the name", () => {
    expect(normalizeCounterparty("O2 Slovakia")).toBe("O2 SLOVAKIA");
    expect(normalizeCounterparty("Bolt.eu")).toBe("BOLT.EU");
  });

  it("is empty for blank text", () => {
    expect(normalizeCounterparty("   ")).toBe("");
  });
});

describe("buildSuggestions", () => {
  it("groups spellings of one counterparty and labels it with the newest spelling", () => {
    const [lidl] = buildSuggestions(
      [
        entry({ counterparty: "LIDL 1234", date: "2026-11-01" }),
        entry({ counterparty: "Lidl", date: "2026-11-20" }),
      ],
      TODAY,
    );
    expect(lidl).toMatchObject({ key: "LIDL", label: "Lidl", count: 2, lastDate: "2026-11-20" });
  });

  it("takes the most used category and account; a tie goes to the newer one", () => {
    const [s] = buildSuggestions(
      [
        entry({ date: "2026-11-01", categoryId: "eating-out", accountId: "cash" }),
        entry({ date: "2026-11-10", categoryId: "groceries", accountId: "checking" }),
        entry({ date: "2026-11-12", categoryId: "groceries", accountId: "cash" }),
      ],
      TODAY,
    );
    expect(s.categoryId).toBe("groceries");
    expect(s.accountId).toBe("cash");
  });

  it("ignores missing categories when choosing one", () => {
    const [s] = buildSuggestions(
      [entry({ categoryId: null, date: "2026-11-20" }), entry({ categoryId: "groceries", date: "2026-11-01" })],
      TODAY,
    );
    expect(s.categoryId).toBe("groceries");
  });

  it("uses the median of the last five amounts, keeping the sign", () => {
    const amounts = [-9900, -1000, -1200, -1100, -5000, -1300];
    const history = amounts.map((amountCents, i) => entry({ amountCents, date: `2026-11-${String(10 + i).padStart(2, "0")}` }));
    // Last five by date: -1000, -1200, -1100, -5000, -1300 → median -1200 (the oldest -9900 is out).
    expect(buildSuggestions(history, TODAY)[0].typicalAmountCents).toBe(-1200);
  });

  it("averages the middle pair for an even sample, in whole cents", () => {
    const [s] = buildSuggestions(
      [entry({ amountCents: -1001, date: "2026-11-01" }), entry({ amountCents: -1000, date: "2026-11-02" })],
      TODAY,
    );
    expect(s.typicalAmountCents).toBe(-1001);
    const [income] = buildSuggestions(
      [entry({ amountCents: 1001, date: "2026-11-01" }), entry({ amountCents: 1000, date: "2026-11-02" })],
      TODAY,
    );
    expect(income.typicalAmountCents).toBe(1001);
  });

  it("works for income too", () => {
    const [s] = buildSuggestions([entry({ counterparty: "Zamestnávateľ", amountCents: 180000 })], TODAY);
    expect(s.typicalAmountCents).toBe(180000);
  });

  it("skips transfers, blank labels and anything outside 180 days or in the future", () => {
    const suggestions = buildSuggestions(
      [
        entry({ counterparty: "Prevod", transferGroupId: "t1" }),
        entry({ counterparty: null, description: "  " }),
        entry({ counterparty: "Staré", date: "2026-05-27" }),
        entry({ counterparty: "Budúce", date: "2026-11-25" }),
        entry({ counterparty: "Hranica", date: "2026-05-28" }),
      ],
      TODAY,
    );
    expect(suggestions.map((s) => s.label)).toEqual(["Hranica"]);
  });

  it("falls back to the description when there is no counterparty", () => {
    const [s] = buildSuggestions([entry({ counterparty: null, description: "Obed v práci" })], TODAY);
    expect(s.label).toBe("Obed v práci");
  });

  it("ranks by count with a bonus for the last 30 days", () => {
    const suggestions = buildSuggestions(
      [
        // Kaufland: 3 old visits → score 3. Lidl: 2 recent visits → score 4.
        entry({ counterparty: "Kaufland", date: "2026-08-01" }),
        entry({ counterparty: "Kaufland", date: "2026-08-02" }),
        entry({ counterparty: "Kaufland", date: "2026-08-03" }),
        entry({ counterparty: "Lidl", date: "2026-11-20" }),
        entry({ counterparty: "Lidl", date: "2026-11-21" }),
      ],
      TODAY,
    );
    expect(suggestions.map((s) => s.key)).toEqual(["LIDL", "KAUFLAND"]);
  });
});

describe("matchSuggestions", () => {
  const suggestions = buildSuggestions(
    [
      entry({ counterparty: "Lidl" }),
      entry({ counterparty: "Lidl" }),
      entry({ counterparty: "Bolt" }),
      entry({ counterparty: "Kaufland" }),
      entry({ counterparty: "Pizza Lidlov" }),
      entry({ counterparty: "Mestská hromadná doprava" }),
    ],
    TODAY,
  );

  it("puts prefix matches before plain contains", () => {
    expect(matchSuggestions("li", suggestions).map((s) => s.label)).toEqual(["Lidl", "Pizza Lidlov"]);
  });

  it("treats a word start like a prefix", () => {
    expect(matchSuggestions("hrom", suggestions).map((s) => s.label)).toEqual(["Mestská hromadná doprava"]);
  });

  it("matches without diacritics or case", () => {
    expect(matchSuggestions("MESTSKA", suggestions)).toHaveLength(1);
  });

  it("returns the top suggestions for an empty query, up to the limit", () => {
    expect(matchSuggestions("", suggestions, 2).map((s) => s.label)).toEqual(["Lidl", "Bolt"]);
  });

  it("returns nothing for an unknown counterparty", () => {
    expect(matchSuggestions("tesco", suggestions)).toEqual([]);
  });
});

describe("frequentEntries", () => {
  it("lists exact repeats first, then fills with the latest entry of each other counterparty", () => {
    const result = frequentEntries(
      [
        entry({ counterparty: "Káva", amountCents: -280, date: "2026-11-20" }),
        entry({ counterparty: "Kava", amountCents: -280, date: "2026-11-22" }),
        entry({ counterparty: "Lidl", amountCents: -2340, date: "2026-11-23" }),
        entry({ counterparty: "Lidl", amountCents: -1870, date: "2026-11-21" }),
        entry({ counterparty: "Bolt", amountCents: -690, date: "2026-11-19" }),
      ],
      TODAY,
    );
    expect(result).toEqual([
      { label: "Kava", amountCents: -280, categoryId: "groceries", accountId: "checking", count: 2 },
      { label: "Lidl", amountCents: -2340, categoryId: "groceries", accountId: "checking", count: 1 },
      { label: "Bolt", amountCents: -690, categoryId: "groceries", accountId: "checking", count: 1 },
    ]);
  });

  it("still lists two repeated amounts of the same counterparty", () => {
    const result = frequentEntries(
      [
        entry({ counterparty: "Lidl", amountCents: -500 }),
        entry({ counterparty: "Lidl", amountCents: -500 }),
        entry({ counterparty: "Lidl", amountCents: -900 }),
        entry({ counterparty: "Lidl", amountCents: -900 }),
      ],
      TODAY,
    );
    expect(result.map((r) => r.amountCents).sort()).toEqual([-500, -900].sort());
  });

  it("treats a different account or category as a different repeat", () => {
    const result = frequentEntries(
      [
        entry({ counterparty: "Bolt", amountCents: -690, accountId: "checking" }),
        entry({ counterparty: "Bolt", amountCents: -690, accountId: "checking" }),
        entry({ counterparty: "Bolt", amountCents: -690, accountId: "cash" }),
        entry({ counterparty: "Bolt", amountCents: -690, accountId: "cash" }),
        entry({ counterparty: "Bolt", amountCents: -690, accountId: "cash", categoryId: "fun" }),
        entry({ counterparty: "Bolt", amountCents: -690, accountId: "cash", categoryId: "fun" }),
      ],
      TODAY,
    );
    expect(result.map((r) => [r.accountId, r.categoryId, r.count])).toHaveLength(3);
    expect(result.every((r) => r.count === 2)).toBe(true);
  });

  it("only looks back 90 days and respects the limit", () => {
    const history = [
      entry({ counterparty: "Staré", date: "2026-08-25" }),
      ...Array.from({ length: 8 }, (_, i) => entry({ counterparty: `Obchod ${String.fromCharCode(65 + i)}` })),
    ];
    const result = frequentEntries(history, TODAY, 6);
    expect(result).toHaveLength(6);
    expect(result.map((r) => r.label)).not.toContain("Staré");
  });
});

describe("defaultAccountId", () => {
  const accounts = [
    { id: "savings", type: "savings", archived: false },
    { id: "checking", type: "checking", archived: false },
    { id: "cash", type: "cash", archived: false },
    { id: "old", type: "checking", archived: true },
  ];

  it("picks the account of the most recently created manual transaction", () => {
    const history = [
      entry({ accountId: "checking", createdAt: "2026-11-24T08:00:00Z" }),
      entry({ accountId: "cash", createdAt: "2026-11-24T09:00:00Z", date: "2026-11-20" }),
    ];
    expect(defaultAccountId(history, accounts)).toBe("cash");
  });

  it("ignores recurring and transfer rows", () => {
    const history = [
      entry({ accountId: "cash", createdAt: "2026-11-24T08:00:00Z" }),
      entry({ accountId: "savings", source: "recurring", createdAt: "2026-11-24T09:00:00Z" }),
      entry({ accountId: "savings", transferGroupId: "t", createdAt: "2026-11-24T10:00:00Z" }),
    ];
    expect(defaultAccountId(history, accounts)).toBe("cash");
  });

  it("falls back to the first active checking account when the last one is archived", () => {
    expect(defaultAccountId([entry({ accountId: "old" })], accounts)).toBe("checking");
  });

  it("falls back to any active account, or null when there is none", () => {
    expect(defaultAccountId([], [{ id: "cash", type: "cash", archived: false }])).toBe("cash");
    expect(defaultAccountId([], [{ id: "old", type: "checking", archived: true }])).toBeNull();
  });
});

describe("parseQuickEntryText", () => {
  it("reads a leading amount with a decimal comma", () => {
    expect(parseQuickEntryText("12,50 lidl")).toEqual({ amountCents: 1250, kind: "expense", label: "lidl" });
  });

  it("reads a trailing amount with a dot and a euro sign", () => {
    expect(parseQuickEntryText("Bolt jazda 6.9€")).toEqual({ amountCents: 690, kind: "expense", label: "Bolt jazda" });
  });

  it("treats a leading plus as income", () => {
    expect(parseQuickEntryText("+1500 mzda")).toEqual({ amountCents: 150000, kind: "income", label: "mzda" });
  });

  it("accepts an amount alone", () => {
    expect(parseQuickEntryText("  7 ")).toEqual({ amountCents: 700, kind: "expense", label: "" });
  });

  it("keeps the whole text as the label when there is no amount", () => {
    expect(parseQuickEntryText("Lidl Žilina")).toEqual({ amountCents: null, kind: "expense", label: "Lidl Žilina" });
  });

  it("does not take a number inside the name as the amount", () => {
    expect(parseQuickEntryText("O2 Slovakia")).toEqual({ amountCents: null, kind: "expense", label: "O2 Slovakia" });
  });
});
