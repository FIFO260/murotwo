import { describe, expect, it } from "vitest";

import { parseQuickAddTask } from "@/lib/tasks/calc/quick-add";

// 2026-11-12 is a Thursday.
const TODAY = "2026-11-12";

describe("parseQuickAddTask", () => {
  it("parses the spec's own example", () => {
    expect(parseQuickAddTask("úloha zajtra prezentácia", TODAY)).toEqual({
      title: "prezentácia",
      dueDate: "2026-11-13",
    });
  });

  it("strips the keyword without diacritics too", () => {
    expect(parseQuickAddTask("uloha dnes cvičenie", TODAY)).toEqual({
      title: "cvičenie",
      dueDate: "2026-11-12",
    });
  });

  it("leaves dueDate null when no date token is present", () => {
    expect(parseQuickAddTask("úloha kúpiť mlieko", TODAY)).toEqual({
      title: "kúpiť mlieko",
      dueDate: null,
    });
  });

  it("works without the leading keyword", () => {
    expect(parseQuickAddTask("kúpiť zajtra mlieko", TODAY)).toEqual({
      title: "kúpiť mlieko",
      dueDate: "2026-11-13",
    });
  });

  it("resolves a weekday name to the next occurrence, diacritic-tolerant", () => {
    expect(parseQuickAddTask("úloha pondelok schôdza", TODAY)).toEqual({
      title: "schôdza",
      dueDate: "2026-11-16",
    });
  });

  it("resolves today's own weekday name to next week, not today", () => {
    expect(parseQuickAddTask("úloha štvrtok report", TODAY)).toEqual({
      title: "report",
      dueDate: "2026-11-19",
    });
  });

  it("only consumes the first date token, keeping later ones as plain text", () => {
    expect(parseQuickAddTask("úloha zajtra zavolať zajtra", TODAY)).toEqual({
      title: "zavolať zajtra",
      dueDate: "2026-11-13",
    });
  });

  it("returns an empty title and no due date for empty input", () => {
    expect(parseQuickAddTask("   ", TODAY)).toEqual({ title: "", dueDate: null });
  });
});
