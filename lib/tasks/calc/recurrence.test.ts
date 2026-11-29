import { describe, expect, it } from "vitest";

import { buildNextOccurrenceTask, copySubtasksAsUnchecked, describeRruleSk } from "@/lib/tasks/calc/recurrence";

describe("buildNextOccurrenceTask", () => {
  const completed = {
    id: "task-1",
    title: "Zaplatiť nájom",
    description: "Prevod na majiteľa",
    priority: "P2",
    project_id: "project-1",
    goal_id: null,
    rrule: "FREQ=MONTHLY;BYMONTHDAY=1",
    due_date: "2026-11-01",
  };

  it("builds the next occurrence with the fields copied over", () => {
    const next = buildNextOccurrenceTask(completed, "a0");
    expect(next).toEqual({
      title: "Zaplatiť nájom",
      description: "Prevod na majiteľa",
      priority: "P2",
      project_id: "project-1",
      goal_id: null,
      rrule: "FREQ=MONTHLY;BYMONTHDAY=1",
      due_date: "2026-12-01",
      status: "todo",
      generated_from_task_id: "task-1",
      position: "a0",
    });
  });

  it("returns null when the rrule is exhausted", () => {
    const exhausted = { ...completed, rrule: "FREQ=MONTHLY;BYMONTHDAY=1;COUNT=1" };
    expect(buildNextOccurrenceTask(exhausted, "a0")).toBeNull();
  });
});

describe("copySubtasksAsUnchecked", () => {
  it("copies titles and resets status to todo regardless of the original state", () => {
    expect(copySubtasksAsUnchecked([{ title: "Kúpiť materiál" }, { title: "Objednať dodávku" }])).toEqual([
      { title: "Kúpiť materiál", status: "todo" },
      { title: "Objednať dodávku", status: "todo" },
    ]);
  });

  it("returns an empty array for a task with no subtasks", () => {
    expect(copySubtasksAsUnchecked([])).toEqual([]);
  });
});

describe("describeRruleSk", () => {
  it("describes a daily recurrence", () => {
    expect(describeRruleSk("FREQ=DAILY")).toBe("Každý deň");
    expect(describeRruleSk("FREQ=DAILY;INTERVAL=3")).toBe("Každých 3 dní");
  });

  it("describes a weekly recurrence with one weekday", () => {
    expect(describeRruleSk("FREQ=WEEKLY;BYDAY=MO")).toBe("Každý týždeň v pondelok");
  });

  it("describes a weekly recurrence with multiple weekdays", () => {
    expect(describeRruleSk("FREQ=WEEKLY;BYDAY=MO,WE,FR")).toBe("Každý týždeň (Pondelok, Streda, Piatok)");
  });

  it("describes a weekly recurrence with an interval", () => {
    expect(describeRruleSk("FREQ=WEEKLY;INTERVAL=2;BYDAY=TU")).toBe("Každých 2 týždňov v utorok");
  });

  it("describes a monthly recurrence by day of month", () => {
    expect(describeRruleSk("FREQ=MONTHLY;BYMONTHDAY=15")).toBe("Každý mesiac (15. deň)");
  });

  it("describes a yearly recurrence by month and day", () => {
    expect(describeRruleSk("FREQ=YEARLY;BYMONTH=1;BYMONTHDAY=1")).toBe("Každý rok (1. január)");
  });
});

describe("describeRruleSk — series end (F5)", () => {
  it("appends UNTIL and COUNT", () => {
    expect(describeRruleSk("FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261216T000000Z")).toBe(
      "Každý týždeň (Pondelok, Streda), do 16. 12. 2026",
    );
    expect(describeRruleSk("FREQ=DAILY;COUNT=5")).toBe("Každý deň, 5-krát");
  });
});
