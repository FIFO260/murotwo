import { describe, expect, it } from "vitest";

import { isRecentlyCompleted, isTopLevelTask, subtaskProgress } from "@/lib/tasks/calc/visibility";

describe("isTopLevelTask", () => {
  it("is true for a task with no parent", () => {
    expect(isTopLevelTask({ parent_id: null })).toBe(true);
  });

  it("is false for a subtask", () => {
    expect(isTopLevelTask({ parent_id: "task-1" })).toBe(false);
  });
});

describe("subtaskProgress", () => {
  it("counts done subtasks out of the total", () => {
    expect(
      subtaskProgress([{ status: "done" }, { status: "todo" }, { status: "done" }, { status: "in_progress" }]),
    ).toEqual({ done: 2, total: 4 });
  });

  it("returns zero of zero for no subtasks", () => {
    expect(subtaskProgress([])).toEqual({ done: 0, total: 0 });
  });
});

describe("isRecentlyCompleted", () => {
  it("is true for a task completed today", () => {
    expect(isRecentlyCompleted("2026-11-12T10:00:00.000Z", "2026-11-12T12:00:00.000Z")).toBe(true);
  });

  it("is true exactly at the 7-day boundary", () => {
    expect(isRecentlyCompleted("2026-11-05T12:00:00.000Z", "2026-11-12T12:00:00.000Z")).toBe(true);
  });

  it("is false just past the 7-day boundary", () => {
    expect(isRecentlyCompleted("2026-11-05T11:59:00.000Z", "2026-11-12T12:00:00.000Z")).toBe(false);
  });

  it("is false for a task completed a month ago", () => {
    expect(isRecentlyCompleted("2026-10-01T12:00:00.000Z", "2026-11-12T12:00:00.000Z")).toBe(false);
  });
});
