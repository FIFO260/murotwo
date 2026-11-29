import { RRule } from "rrule";

export type Freq = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

export const FREQ_VALUES: Record<Freq, number> = {
  DAILY: RRule.DAILY,
  WEEKLY: RRule.WEEKLY,
  MONTHLY: RRule.MONTHLY,
  YEARLY: RRule.YEARLY,
};
const FREQ_FROM_VALUE: Record<number, Freq> = {
  [RRule.DAILY]: "DAILY",
  [RRule.WEEKLY]: "WEEKLY",
  [RRule.MONTHLY]: "MONTHLY",
  [RRule.YEARLY]: "YEARLY",
};

/** How a series ends — "Nikdy", "Do dátumu" (UNTIL, inclusive) or "Počet" (COUNT). */
export type RecurrenceEnd = { type: "never" } | { type: "until"; dateISO: string } | { type: "count"; count: number };

export type RecurrenceState = {
  freq: Freq;
  interval: number;
  /** 0 = Monday … 6 = Sunday (rrule's weekday numbering). */
  byweekday: number[];
  bymonthday: number;
  bymonth: number;
  end: RecurrenceEnd;
};

export const DEFAULT_RECURRENCE_STATE: RecurrenceState = {
  freq: "WEEKLY",
  interval: 1,
  byweekday: [0],
  bymonthday: 1,
  bymonth: 1,
  end: { type: "never" },
};

/**
 * The default state anchored to a start date: a weekly series starts on its
 * own weekday, a monthly/yearly one on its own day — otherwise "Týždenne"
 * from a Wednesday preselected Monday and the series' first day was a day it
 * never occurs on (A17 critique).
 */
export function defaultRecurrenceStateFor(startDateISO: string | undefined): RecurrenceState {
  if (!startDateISO || !/^\d{4}-\d{2}-\d{2}$/.test(startDateISO)) return DEFAULT_RECURRENCE_STATE;
  const [year, month, day] = startDateISO.split("-").map(Number);
  const mondayFirst = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  return { ...DEFAULT_RECURRENCE_STATE, byweekday: [mondayFirst], bymonthday: day, bymonth: month };
}

function utcDateISO(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

/** `null` means "Nikdy" (no recurrence). Unparseable strings also read as `null`. */
export function parseRrule(rrule: string): RecurrenceState | null {
  if (!rrule) return null;
  try {
    const parsed = RRule.fromString(rrule).origOptions;
    const freq = FREQ_FROM_VALUE[parsed.freq as number] ?? "WEEKLY";
    const byweekdayRaw = Array.isArray(parsed.byweekday) ? parsed.byweekday : parsed.byweekday ? [parsed.byweekday] : [];
    const weekdayCodes = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
    const byweekday = byweekdayRaw.map((day) => {
      if (typeof day === "number") return day;
      if (typeof day === "string") return Math.max(0, weekdayCodes.indexOf(day));
      return day.weekday;
    });
    const end: RecurrenceEnd = parsed.until
      ? { type: "until", dateISO: utcDateISO(parsed.until) }
      : typeof parsed.count === "number"
        ? { type: "count", count: parsed.count }
        : { type: "never" };

    return {
      freq,
      interval: parsed.interval ?? 1,
      byweekday: byweekday.length > 0 ? byweekday : [0],
      bymonthday: typeof parsed.bymonthday === "number" ? parsed.bymonthday : 1,
      bymonth: typeof parsed.bymonth === "number" ? parsed.bymonth : 1,
      end,
    };
  } catch {
    return null;
  }
}

/**
 * State → RRULE string without DTSTART (the series' own start is the anchor).
 * UNTIL is written as that day's UTC midnight, which matches the calendar-day
 * expansion in lib/rrule.ts and makes the end day inclusive.
 */
export function serializeRrule(state: RecurrenceState): string {
  const options: ConstructorParameters<typeof RRule>[0] = {
    freq: FREQ_VALUES[state.freq],
    interval: state.interval,
  };
  if (state.freq === "WEEKLY") options.byweekday = state.byweekday.length > 0 ? state.byweekday : [0];
  if (state.freq === "MONTHLY") options.bymonthday = state.bymonthday;
  if (state.freq === "YEARLY") {
    options.bymonth = state.bymonth;
    options.bymonthday = state.bymonthday;
  }
  if (state.end.type === "until") {
    const [year, month, day] = state.end.dateISO.split("-").map(Number);
    options.until = new Date(Date.UTC(year, month - 1, day));
  }
  if (state.end.type === "count") options.count = Math.max(1, state.end.count);
  return new RRule(options).toString().replace(/^RRULE:/, "");
}
