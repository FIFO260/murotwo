import { describe, expect, it } from "vitest";

import { budgetStatus, budgetStatusTone } from "@/lib/finance/calc/budget-status";

describe("budgetStatus", () => {
  it("is good below 70%", () => {
    expect(budgetStatus(0)).toBe("good");
    expect(budgetStatus(69.9)).toBe("good");
  });

  it("is warning from 70% up to 90%", () => {
    expect(budgetStatus(70)).toBe("warning");
    expect(budgetStatus(89.9)).toBe("warning");
  });

  it("is critical from 90% up to 100%", () => {
    expect(budgetStatus(90)).toBe("critical");
    expect(budgetStatus(99.9)).toBe("critical");
  });

  it("is exceeded at 100% and above", () => {
    expect(budgetStatus(100)).toBe("exceeded");
    expect(budgetStatus(150)).toBe("exceeded");
  });
});

describe("budgetStatusTone", () => {
  it("maps good to positive", () => {
    expect(budgetStatusTone("good")).toBe("positive");
  });

  it("maps warning to warning", () => {
    expect(budgetStatusTone("warning")).toBe("warning");
  });

  it("maps critical and exceeded to negative", () => {
    expect(budgetStatusTone("critical")).toBe("negative");
    expect(budgetStatusTone("exceeded")).toBe("negative");
  });
});
