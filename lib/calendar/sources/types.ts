import type { ProviderId } from "@/lib/calendar/providers/types";

/**
 * What the client may know about a connected source — never credentials,
 * not even as ciphertext (plan F5 §6).
 */
export type CalendarSourceView = {
  id: string;
  provider: ProviderId;
  accountLabel: string | null;
  /** The user's own name for the card (F7 block L), or null. */
  displayName: string | null;
  enabled: boolean;
  status: "connected" | "error" | "reauth_required";
  /** Sanitized Slovak message from `toSyncError`. */
  lastError: string | null;
  lastSyncedAt: string | null;
  calendars: CalendarSourceCalendarView[];
};

export type CalendarSourceCalendarView = {
  id: string;
  name: string;
  enabled: boolean;
  /** Palette key picked by the user, or null (provider colour). */
  colorKey: string | null;
  /** Resolved stripe colour. */
  color: string;
};
