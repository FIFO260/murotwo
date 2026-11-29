import { addDays } from "date-fns";

import { parseIsoDateLocal, toLocalISODate } from "@/lib/dates";

function normalizeToken(token: string): string {
  return token
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

// Keys are diacritic-stripped (matched after normalizeToken) — values use
// JS `Date#getDay()`'s convention (0 = Sunday), not the Monday-start week
// used elsewhere in lib/tasks/calc/buckets.ts, since this just needs to
// match the native getDay() result directly.
const WEEKDAY_TOKENS: Record<string, number> = {
  nedela: 0,
  pondelok: 1,
  utorok: 2,
  streda: 3,
  stvrtok: 4,
  piatok: 5,
  sobota: 6,
};

/** Strictly after today — "pondelok" always means the next Monday, never today even if today is Monday. */
function nextWeekdayOnOrAfterTomorrow(todayISO: string, targetDow: number): string {
  let date = addDays(parseIsoDateLocal(todayISO), 1);
  for (let i = 0; i < 7; i++) {
    if (date.getDay() === targetDow) return toLocalISODate(date);
    date = addDays(date, 1);
  }
  return toLocalISODate(date);
}

/**
 * Parses the one quick-add shape the spec gives ("úloha zajtra prezentácia"):
 * an optional leading "úloha"/"uloha" keyword, at most one Slovak date token
 * (dnes/zajtra/a weekday name) anywhere in the text, and the remaining words
 * as the title. No priority/project/tag tokens — out of scope for F3's
 * quick-add grammar (see the plan's open questions).
 */
export function parseQuickAddTask(raw: string, todayISO: string): { title: string; dueDate: string | null } {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { title: "", dueDate: null };

  if (normalizeToken(tokens[0]) === "uloha") tokens.shift();

  let dueDate: string | null = null;
  let dateTokenConsumed = false;
  const remaining: string[] = [];

  for (const token of tokens) {
    if (!dateTokenConsumed) {
      const normalized = normalizeToken(token);

      if (normalized === "dnes") {
        dueDate = todayISO;
        dateTokenConsumed = true;
        continue;
      }
      if (normalized === "zajtra") {
        dueDate = toLocalISODate(addDays(parseIsoDateLocal(todayISO), 1));
        dateTokenConsumed = true;
        continue;
      }
      if (normalized in WEEKDAY_TOKENS) {
        dueDate = nextWeekdayOnOrAfterTomorrow(todayISO, WEEKDAY_TOKENS[normalized]);
        dateTokenConsumed = true;
        continue;
      }
    }
    remaining.push(token);
  }

  return { title: remaining.join(" "), dueDate };
}
