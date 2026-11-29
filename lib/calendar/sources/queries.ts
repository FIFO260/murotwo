import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveExternalCalendarColor } from "@/lib/calendar/colors";
import type { ProviderId } from "@/lib/calendar/providers/types";
import type { CalendarSourceView } from "@/lib/calendar/sources/types";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/database";

/**
 * The only module that reads `calendar_sources` (plan F5 §6): explicit
 * columns everywhere, and `credentials_encrypted` only in
 * `loadSourcesForSync`, whose result never leaves the server.
 */

const SOURCE_COLUMNS = "id, provider, account_label, display_name, enabled, status, last_error, last_synced_at";

/** Connected sources with their calendars, for /kalendar/zdroje. */
export async function getCalendarSources(): Promise<CalendarSourceView[]> {
  const supabase = await createClient();
  const [sources, calendars] = await Promise.all([
    supabase.from("calendar_sources").select(SOURCE_COLUMNS).order("created_at"),
    supabase
      .from("calendar_source_calendars")
      .select("id, source_id, name, enabled, color, provider_color")
      .order("name"),
  ]);
  if (sources.error) throw sources.error;
  if (calendars.error) throw calendars.error;

  return sources.data.map((source) => ({
    id: source.id,
    provider: source.provider as ProviderId,
    accountLabel: source.account_label,
    displayName: source.display_name,
    enabled: source.enabled,
    status: source.status as CalendarSourceView["status"],
    lastError: source.last_error,
    lastSyncedAt: source.last_synced_at,
    calendars: calendars.data
      .filter((calendar) => calendar.source_id === source.id)
      .map((calendar) => ({
        id: calendar.id,
        name: calendar.name,
        enabled: calendar.enabled,
        colorKey: calendar.color,
        color: resolveExternalCalendarColor(calendar.color, calendar.provider_color),
      })),
  }));
}

export type SourceForSync = {
  id: string;
  provider: string;
  lastSyncedAt: string | null;
  credentialsEncrypted: string;
};

/** Enabled sources (optionally just one) with their ciphertext — server-side sync only. */
export async function loadSourcesForSync(
  supabase: SupabaseClient<Database>,
  sourceId?: string,
): Promise<SourceForSync[]> {
  let query = supabase
    .from("calendar_sources")
    .select("id, provider, last_synced_at, credentials_encrypted")
    .eq("enabled", true);
  if (sourceId) query = query.eq("id", sourceId);
  const { data, error } = await query;
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    provider: row.provider,
    lastSyncedAt: row.last_synced_at,
    credentialsEncrypted: row.credentials_encrypted,
  }));
}

/**
 * Calendars of enabled sources for the calendar's layer panel (on and off),
 * plus whether any source exists at all (the Synchronizovať button).
 */
export async function getExternalCalendarLayers(
  supabase: SupabaseClient<Database>,
): Promise<{ hasSources: boolean; calendars: { id: string; name: string; color: string; enabled: boolean }[] }> {
  const [sources, calendars] = await Promise.all([
    supabase.from("calendar_sources").select("id, enabled"),
    supabase
      .from("calendar_source_calendars")
      .select("id, source_id, name, enabled, color, provider_color")
      .order("name"),
  ]);
  if (sources.error) throw sources.error;
  if (calendars.error) throw calendars.error;

  const enabledSources = new Set(sources.data.filter((source) => source.enabled).map((source) => source.id));
  return {
    hasSources: sources.data.length > 0,
    calendars: calendars.data
      .filter((calendar) => enabledSources.has(calendar.source_id))
      .map((calendar) => ({
        id: calendar.id,
        name: calendar.name,
        enabled: calendar.enabled,
        color: resolveExternalCalendarColor(calendar.color, calendar.provider_color),
      })),
  };
}
