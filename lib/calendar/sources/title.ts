import type { CalendarSourceView } from "@/lib/calendar/sources/types";

export const PROVIDER_META: Record<CalendarSourceView["provider"], { name: string; description: string }> = {
  google: { name: "Google Kalendár", description: "Prihlásenie cez Google, výber kalendárov." },
  apple: { name: "Apple iCloud", description: "CalDAV s heslom pre aplikácie." },
  notion: { name: "Notion", description: "Databázy s vlastnosťou Date." },
  ics: { name: "Odber .ics", description: "Zdieľaný alebo verejný odkaz na kalendár." },
};

/**
 * What a source holds, as its card title — not the provider name, which
 * every .ics subscription shares (F5 E1 critique): an .ics feed is titled
 * by its calendar's own name, Apple by "Apple iCloud" over the Apple ID.
 */
export function sourceTitle(source: CalendarSourceView): string {
  if (source.displayName) return source.displayName;
  if (source.provider === "ics") return source.calendars[0]?.name ?? source.accountLabel ?? PROVIDER_META.ics.name;
  return PROVIDER_META[source.provider].name;
}
