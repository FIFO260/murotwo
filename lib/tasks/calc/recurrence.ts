import { RRule } from "rrule";

import { nextOccurrenceAfter } from "@/lib/rrule";

export { nextOccurrenceAfter };

export type RecurringTaskSource = {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  project_id: string | null;
  goal_id: string | null;
  rrule: string;
  due_date: string;
};

export type NextOccurrenceTaskInput = {
  title: string;
  description: string | null;
  priority: string;
  project_id: string | null;
  goal_id: string | null;
  rrule: string;
  due_date: string;
  status: "todo";
  generated_from_task_id: string;
  position: string;
};

/**
 * Builds the insert payload for the next occurrence of a completed
 * recurring task — or `null` when the RRULE is exhausted (COUNT/UNTIL),
 * in which case the caller just completes the task with no new row.
 * `position` is supplied by the caller (it depends on the target group's
 * existing positions, a query concern this pure function has no access to).
 */
export function buildNextOccurrenceTask(completed: RecurringTaskSource, position: string): NextOccurrenceTaskInput | null {
  const dueDate = nextOccurrenceAfter(completed.rrule, completed.due_date);
  if (dueDate === null) return null;

  return {
    title: completed.title,
    description: completed.description,
    priority: completed.priority,
    project_id: completed.project_id,
    goal_id: completed.goal_id,
    rrule: completed.rrule,
    due_date: dueDate,
    status: "todo",
    generated_from_task_id: completed.id,
    position,
  };
}

/** The next occurrence always copies subtasks over as unchecked, regardless of their state on the completed task. */
export function copySubtasksAsUnchecked(subtasks: { title: string }[]): { title: string; status: "todo" }[] {
  return subtasks.map((subtask) => ({ title: subtask.title, status: "todo" }));
}

const WEEKDAY_NOMINATIVE = ["Pondelok", "Utorok", "Streda", "Štvrtok", "Piatok", "Sobota", "Nedeľa"];
const WEEKDAY_LOCATIVE = ["pondelok", "utorok", "stredu", "štvrtok", "piatok", "sobotu", "nedeľu"];
const MONTH_NOMINATIVE = [
  "január",
  "február",
  "marec",
  "apríl",
  "máj",
  "jún",
  "júl",
  "august",
  "september",
  "október",
  "november",
  "december",
];

function normalizeWeekdays(byweekday: unknown): number[] {
  const raw = Array.isArray(byweekday) ? byweekday : byweekday ? [byweekday] : [];
  const codes = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
  return raw.map((day) => {
    if (typeof day === "number") return day;
    if (typeof day === "string") return Math.max(0, codes.indexOf(day));
    return (day as { weekday: number }).weekday;
  });
}

/**
 * Human-readable Slovak summary for the Opakované view — covers the
 * frequencies `RecurrencePicker` offers (daily/weekly/monthly/yearly, each
 * with an interval). `interval > 1` uses a simplified plural ("Každých 3
 * dní") rather than strict Slovak numeral-noun agreement (which would need
 * "3 dni" for 2-4, "3 dní" for 5+) — acceptable for this secondary overview
 * text, not worth a full pluralization helper.
 */
export function describeRruleSk(rrule: string): string {
  const options = RRule.fromString(rrule).origOptions;
  const base = describeFrequency(options);
  if (options.until) {
    const until = options.until;
    return `${base}, do ${until.getUTCDate()}. ${until.getUTCMonth() + 1}. ${until.getUTCFullYear()}`;
  }
  if (typeof options.count === "number") return `${base}, ${options.count}-krát`;
  return base;
}

function describeFrequency(options: ReturnType<typeof RRule.fromString>["origOptions"]): string {
  const interval = options.interval ?? 1;

  switch (options.freq) {
    case RRule.DAILY:
      return interval === 1 ? "Každý deň" : `Každých ${interval} dní`;

    case RRule.WEEKLY: {
      const days = normalizeWeekdays(options.byweekday);
      const base = interval === 1 ? "Každý týždeň" : `Každých ${interval} týždňov`;
      if (days.length === 1) return `${base} v ${WEEKDAY_LOCATIVE[days[0]]}`;
      if (days.length > 1) return `${base} (${days.map((day) => WEEKDAY_NOMINATIVE[day]).join(", ")})`;
      return base;
    }

    case RRule.MONTHLY: {
      const base = interval === 1 ? "Každý mesiac" : `Každých ${interval} mesiacov`;
      const day = typeof options.bymonthday === "number" ? options.bymonthday : null;
      return day !== null ? `${base} (${day}. deň)` : base;
    }

    case RRule.YEARLY: {
      const base = interval === 1 ? "Každý rok" : `Každých ${interval} rokov`;
      const month = typeof options.bymonth === "number" ? options.bymonth : null;
      const day = typeof options.bymonthday === "number" ? options.bymonthday : null;
      if (month !== null && day !== null) return `${base} (${day}. ${MONTH_NOMINATIVE[month - 1]})`;
      return base;
    }

    default:
      return "Opakuje sa";
  }
}
