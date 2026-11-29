import { describe, expect, it } from "vitest";

import { excludeTransfers, isTransfer } from "@/lib/finance/calc/transfers";

describe("isTransfer", () => {
  it("is false when transfer_group_id is null", () => {
    expect(isTransfer({ transfer_group_id: null })).toBe(false);
  });

  it("is true when transfer_group_id is set", () => {
    expect(isTransfer({ transfer_group_id: "group-1" })).toBe(true);
  });
});

describe("excludeTransfers", () => {
  it("filters out transfer legs, keeping everything else", () => {
    const transactions = [
      { id: "1", transfer_group_id: null },
      { id: "2", transfer_group_id: "group-1" },
      { id: "3", transfer_group_id: "group-1" },
      { id: "4", transfer_group_id: null },
    ];

    expect(excludeTransfers(transactions).map((t) => t.id)).toEqual(["1", "4"]);
  });

  it("returns everything when there are no transfers", () => {
    const transactions = [
      { id: "1", transfer_group_id: null },
      { id: "2", transfer_group_id: null },
    ];

    expect(excludeTransfers(transactions)).toHaveLength(2);
  });
});
