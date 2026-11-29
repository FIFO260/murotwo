import "server-only";

import { appleProvider } from "@/lib/calendar/providers/apple";
import { icsProvider } from "@/lib/calendar/providers/ics";
import type { CalendarProvider, ProviderId } from "@/lib/calendar/providers/types";

/**
 * Implemented providers (Google was skipped in F5 — block G); a stored
 * source whose provider isn't registered is left alone by sync.
 */
const PROVIDERS: Partial<Record<ProviderId, CalendarProvider>> = { apple: appleProvider, ics: icsProvider };

export function getProvider(id: string): CalendarProvider | null {
  return Object.hasOwn(PROVIDERS, id) ? (PROVIDERS[id as ProviderId] ?? null) : null;
}
