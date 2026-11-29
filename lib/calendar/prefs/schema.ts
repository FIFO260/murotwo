import { z } from "zod";

import { DEFAULT_CALENDAR_LAYERS, type CalendarLayers } from "@/lib/calendar/calc/merge";

export const calendarPrefsSchema = z.object({
  tasksLayer: z.boolean(),
  healthLayer: z.boolean(),
  hiddenTags: z.array(z.string().max(40)).max(100),
  heuristicDedupe: z.boolean(),
});

export const setCalendarPrefsSchema = calendarPrefsSchema.partial();
export type SetCalendarPrefsInput = z.infer<typeof setCalendarPrefsSchema>;

/**
 * `user_settings.calendar_prefs` is jsonb — whatever is stored (older shape,
 * missing keys, hand-edited) is read field by field over the defaults, never
 * trusted wholesale and never allowed to break the page.
 */
export function parseCalendarPrefs(value: unknown): CalendarLayers {
  if (typeof value !== "object" || value === null) return DEFAULT_CALENDAR_LAYERS;
  const result = calendarPrefsSchema.partial().safeParse(value);
  return result.success ? { ...DEFAULT_CALENDAR_LAYERS, ...result.data } : DEFAULT_CALENDAR_LAYERS;
}
