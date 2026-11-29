import { daysBetweenISO } from "@/lib/dates";
import { parseEurInputToCents } from "@/lib/money";

// Quick entry (F6 QE): everything the evening "Nová transakcia" form
// prefills is derived from the person's own history — no rules table, no
// stored preferences. Pure functions; the server computes them once and
// ships only the compact result to the client.

export type HistoryEntry = {
  date: string;
  amountCents: number;
  counterparty: string | null;
  description: string | null;
  categoryId: string | null;
  accountId: string;
  transferGroupId: string | null;
  source: string;
  createdAt: string;
};

export type Suggestion = {
  key: string;
  /** Most recently typed spelling, shown and saved as the counterparty. */
  label: string;
  categoryId: string | null;
  accountId: string;
  /** Median of the last five amounts, sign kept (− expense, + income). */
  typicalAmountCents: number;
  count: number;
  lastDate: string;
};

export type FrequentEntry = {
  label: string;
  amountCents: number;
  categoryId: string | null;
  accountId: string;
  count: number;
};

export type QuickEntryAccount = { id: string; type: string; archived: boolean };

export const SUGGESTION_WINDOW_DAYS = 180;
export const FREQUENT_WINDOW_DAYS = 90;
const RECENT_BONUS_DAYS = 30;
const TYPICAL_AMOUNT_SAMPLE = 5;

/**
 * Grouping key for a counterparty: case, diacritics and spacing ignored, and
 * trailing terminal/branch numbers dropped ("Lidl 1234" = "LIDL").
 */
export function normalizeCounterparty(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(\s+[\d#*/.\-]+)+$/, "")
    .trim();
}

function labelOf(entry: HistoryEntry): string {
  return (entry.counterparty ?? entry.description ?? "").trim();
}

/** Newest first: by date, then by creation time. */
function byNewest(a: HistoryEntry, b: HistoryEntry): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
}

function inWindow(entry: HistoryEntry, today: string, days: number): boolean {
  const age = daysBetweenISO(entry.date, today);
  return age >= 0 && age <= days;
}

/** Most frequent value; a tie goes to the one seen first in `newestFirst`. */
function modeOf<T>(newestFirst: T[]): T | undefined {
  const counts = new Map<T, number>();
  for (const value of newestFirst) counts.set(value, (counts.get(value) ?? 0) + 1);
  let best: T | undefined;
  let bestCount = 0;
  for (const value of newestFirst) {
    const count = counts.get(value)!;
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Integer-cent median; an even sample averages the middle pair, rounded half
 * away from zero so an expense and the same income round alike.
 */
function medianCents(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle];
  const mean = (sorted[middle - 1] + sorted[middle]) / 2;
  return Math.sign(mean) * Math.round(Math.abs(mean));
}

function usable(history: HistoryEntry[], today: string, days: number): HistoryEntry[] {
  return history
    .filter((entry) => entry.transferGroupId === null && labelOf(entry) !== "" && inWindow(entry, today, days))
    .sort(byNewest);
}

function score(entries: HistoryEntry[], today: string): number {
  return entries.length + entries.filter((entry) => daysBetweenISO(entry.date, today) <= RECENT_BONUS_DAYS).length;
}

/** One suggestion per counterparty seen in the last 180 days, best first. Transfers are skipped. */
export function buildSuggestions(history: HistoryEntry[], today: string): Suggestion[] {
  const groups = new Map<string, HistoryEntry[]>();
  for (const entry of usable(history, today, SUGGESTION_WINDOW_DAYS)) {
    const key = normalizeCounterparty(labelOf(entry));
    if (key === "") continue;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }

  const scored = [...groups.entries()].map(([key, entries]) => {
    const categoryIds = entries.map((entry) => entry.categoryId).filter((id): id is string => id !== null);
    return {
      score: score(entries, today),
      suggestion: {
        key,
        label: labelOf(entries[0]),
        categoryId: modeOf(categoryIds) ?? null,
        accountId: modeOf(entries.map((entry) => entry.accountId))!,
        typicalAmountCents: medianCents(entries.slice(0, TYPICAL_AMOUNT_SAMPLE).map((entry) => entry.amountCents)),
        count: entries.length,
        lastDate: entries[0].date,
      },
    };
  });

  return scored
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.suggestion.lastDate < b.suggestion.lastDate ? 1 : a.suggestion.lastDate > b.suggestion.lastDate ? -1 : 0) ||
        a.suggestion.label.localeCompare(b.suggestion.label, "sk"),
    )
    .map(({ suggestion }) => suggestion);
}

/**
 * Suggestions for what has been typed so far: whole-key or word prefix matches
 * before plain "contains", each group in score order. Empty query → the top ones.
 */
export function matchSuggestions(query: string, suggestions: Suggestion[], limit = 6): Suggestion[] {
  const needle = normalizeCounterparty(query);
  if (needle === "") return suggestions.slice(0, limit);

  const prefix: Suggestion[] = [];
  const contains: Suggestion[] = [];
  for (const suggestion of suggestions) {
    if (suggestion.key.startsWith(needle) || suggestion.key.includes(` ${needle}`)) prefix.push(suggestion);
    else if (suggestion.key.includes(needle)) contains.push(suggestion);
  }
  return [...prefix, ...contains].slice(0, limit);
}

/**
 * "Zopakovať" chips: exact repeats (same counterparty, amount, category and
 * account) seen at least twice in 90 days, then the latest entries of other
 * counterparties to fill up the row — one chip per counterparty there, so a
 * row never shows "Lidl" twice with two one-off amounts.
 */
export function frequentEntries(history: HistoryEntry[], today: string, limit = 6): FrequentEntry[] {
  const entries = usable(history, today, FREQUENT_WINDOW_DAYS);
  const comboKey = (entry: HistoryEntry) =>
    [normalizeCounterparty(labelOf(entry)), entry.amountCents, entry.categoryId ?? "", entry.accountId].join("|");

  const combos = new Map<string, HistoryEntry[]>();
  for (const entry of entries) combos.set(comboKey(entry), [...(combos.get(comboKey(entry)) ?? []), entry]);

  const toEntry = (group: HistoryEntry[]): FrequentEntry => ({
    label: labelOf(group[0]),
    amountCents: group[0].amountCents,
    categoryId: group[0].categoryId,
    accountId: group[0].accountId,
    count: group.length,
  });

  const repeated = [...combos.entries()]
    .filter(([, group]) => group.length >= 2)
    .sort(([, a], [, b]) => score(b, today) - score(a, today) || byNewest(a[0], b[0]));

  const result = repeated.slice(0, limit).map(([, group]) => toEntry(group));
  const takenCombos = new Set(repeated.slice(0, limit).map(([key]) => key));
  const filledCounterparties = new Set<string>();
  for (const entry of entries) {
    if (result.length >= limit) break;
    const key = comboKey(entry);
    const counterparty = normalizeCounterparty(labelOf(entry));
    if (takenCombos.has(key) || filledCounterparties.has(counterparty)) continue;
    takenCombos.add(key);
    filledCounterparties.add(counterparty);
    result.push(toEntry(combos.get(key)!));
  }
  return result;
}

/**
 * The account to preselect: the one of the most recently created hand-entered
 * transaction (recurring ones are generated, not "used"), if still active;
 * otherwise the first active checking account, otherwise any active one.
 */
export function defaultAccountId(history: HistoryEntry[], accounts: QuickEntryAccount[]): string | null {
  const active = accounts.filter((account) => !account.archived);
  const activeIds = new Set(active.map((account) => account.id));

  const lastManual = history
    .filter((entry) => entry.source !== "recurring" && entry.transferGroupId === null)
    .reduce<HistoryEntry | null>((latest, entry) => (!latest || entry.createdAt > latest.createdAt ? entry : latest), null);
  if (lastManual && activeIds.has(lastManual.accountId)) return lastManual.accountId;

  return (active.find((account) => account.type === "checking") ?? active[0])?.id ?? null;
}

export type ParsedQuickEntry = { amountCents: number | null; kind: "expense" | "income"; label: string };

const AMOUNT = String.raw`(\+)?\s*(\d+(?:[.,]\d{1,2})?)\s*€?`;
const LEADING = new RegExp(String.raw`^${AMOUNT}(?:\s+(.*))?$`);
const TRAILING = new RegExp(String.raw`^(.*?)\s+${AMOUNT}$`);

/**
 * Palette text like "12,50 lidl", "lidl 12.50" or "+1500 mzda" → amount
 * (magnitude), kind (a leading "+" means income) and the rest as the label.
 * No amount found → the whole text is the label.
 */
export function parseQuickEntryText(text: string): ParsedQuickEntry {
  const trimmed = text.trim().replace(/\s+/g, " ");

  const leading = LEADING.exec(trimmed);
  if (leading) {
    return {
      amountCents: parseEurInputToCents(leading[2]),
      kind: leading[1] ? "income" : "expense",
      label: (leading[3] ?? "").trim(),
    };
  }
  const trailing = TRAILING.exec(trimmed);
  if (trailing) {
    return { amountCents: parseEurInputToCents(trailing[3]), kind: trailing[2] ? "income" : "expense", label: trailing[1] };
  }
  return { amountCents: null, kind: "expense", label: trimmed };
}
