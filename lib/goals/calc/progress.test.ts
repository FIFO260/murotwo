import { describe, expect, it } from "vitest";

import {
  computeGoalProgressPercent,
  linkedTasksCompletionRatio,
  milestonesCompletionRatio,
} from "@/lib/goals/calc/progress";

describe("milestonesCompletionRatio", () => {
  it("is null with no milestones — nothing to weigh in", () => {
    expect(milestonesCompletionRatio([])).toBeNull();
  });

  it("is the fraction done", () => {
    const milestones = [{ done: true }, { done: true }, { done: false }, { done: false }];
    expect(milestonesCompletionRatio(milestones)).toBe(0.5);
  });
});

describe("linkedTasksCompletionRatio", () => {
  it("is null when there are no top-level tasks linked", () => {
    const tasks = [{ status: "done", parent_id: "parent-1" }]; // a subtask only
    expect(linkedTasksCompletionRatio(tasks)).toBeNull();
  });

  it("counts only top-level tasks, ignoring subtasks entirely", () => {
    const tasks = [
      { status: "done", parent_id: null },
      { status: "todo", parent_id: null },
      { status: "done", parent_id: "parent-1" }, // subtask — must not count
    ];
    expect(linkedTasksCompletionRatio(tasks)).toBe(0.5);
  });
});

describe("computeGoalProgressPercent", () => {
  it("is 0 when nothing is linked at all", () => {
    expect(computeGoalProgressPercent({ milestonesRatio: null, tasksRatio: null, habitsAdherenceRatio: null })).toBe(
      0,
    );
  });

  it("averages equally across whatever is linked when no weights are given", () => {
    const percent = computeGoalProgressPercent({
      milestonesRatio: 1,
      tasksRatio: 0.5,
      habitsAdherenceRatio: null,
    });
    expect(percent).toBe(75); // (1 + 0.5) / 2 = 0.75
  });

  it("ignores a null category entirely rather than treating it as 0", () => {
    const withoutHabits = computeGoalProgressPercent({
      milestonesRatio: 0.5,
      tasksRatio: null,
      habitsAdherenceRatio: null,
    });
    expect(withoutHabits).toBe(50); // not (0.5 + 0 + 0) / 3
  });

  it("normalizes weights across only the categories actually present", () => {
    const percent = computeGoalProgressPercent(
      { milestonesRatio: 0.5, tasksRatio: 1, habitsAdherenceRatio: null },
      { milestones: 70, tasks: 30, habits: 50 }, // habits weight ignored — not linked
    );
    expect(percent).toBe(65); // 0.5*0.7 + 1*0.3 = 0.65
  });

  it("falls back to an equal split when weights are degenerate (sum to 0)", () => {
    const percent = computeGoalProgressPercent(
      { milestonesRatio: 1, tasksRatio: 0, habitsAdherenceRatio: null },
      { milestones: 0, tasks: 0 },
    );
    expect(percent).toBe(50); // (1 + 0) / 2
  });
});

describe("computeGoalProgressPercent — savings (F6)", () => {
  it("adds linked savings as a fourth category, split evenly by default", () => {
    expect(
      computeGoalProgressPercent({ milestonesRatio: 1, tasksRatio: null, habitsAdherenceRatio: null, savingsRatio: 0.5 }),
    ).toBe(75);
  });

  it("counts savings alone when nothing else is linked", () => {
    expect(
      computeGoalProgressPercent({ milestonesRatio: null, tasksRatio: null, habitsAdherenceRatio: null, savingsRatio: 0.3 }),
    ).toBe(30);
  });

  it("honours a savings weight", () => {
    expect(
      computeGoalProgressPercent(
        { milestonesRatio: 0, tasksRatio: null, habitsAdherenceRatio: null, savingsRatio: 1 },
        { milestones: 25, savings: 75 },
      ),
    ).toBe(75);
  });
});
