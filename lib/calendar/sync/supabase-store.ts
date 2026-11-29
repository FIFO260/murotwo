import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { encryptSecret } from "@/lib/crypto/secrets";
import type { SyncStore } from "@/lib/calendar/sync/engine";
import type { Database } from "@/lib/types/database";

/** Upserts are chunked so one busy calendar can't exceed the request size limit. */
const UPSERT_CHUNK = 500;

/**
 * `SyncStore` over the user's own Supabase client — every statement runs
 * under RLS as that user, so a sync can only ever touch their rows. Errors
 * are rethrown as-is; the engine turns them into a generic message.
 */
export function createSupabaseSyncStore(supabase: SupabaseClient<Database>, userId: string): SyncStore {
  const check = ({ error }: { error: unknown }) => {
    if (error) throw error;
  };

  return {
    async acquireLease(sourceId, nowISO, cutoffISO) {
      // Conditional update + returning: atomic without an RPC (plan F5 §7).
      const { data, error } = await supabase
        .from("calendar_sources")
        .update({ sync_started_at: nowISO })
        .eq("id", sourceId)
        .or(`sync_started_at.is.null,sync_started_at.lt.${cutoffISO}`)
        .select("id");
      if (error) throw error;
      return data.length > 0;
    },

    async listCalendars(sourceId) {
      const { data, error } = await supabase
        .from("calendar_source_calendars")
        .select("id, external_id, enabled, mapping")
        .eq("source_id", sourceId)
        .order("created_at");
      if (error) throw error;
      return data.map((row) => ({
        id: row.id,
        externalId: row.external_id,
        enabled: row.enabled,
        mapping: row.mapping,
      }));
    },

    async applyCalendarPlan(sourceId, plan) {
      if (plan.remove.length > 0) {
        check(await supabase.from("calendar_source_calendars").delete().in("id", plan.remove));
      }
      for (const calendar of plan.update) {
        check(
          await supabase
            .from("calendar_source_calendars")
            .update({ name: calendar.name, provider_color: calendar.providerColor })
            .eq("id", calendar.id),
        );
      }
      if (plan.insert.length > 0) {
        check(
          await supabase.from("calendar_source_calendars").insert(
            plan.insert.map((calendar) => ({
              user_id: userId,
              source_id: sourceId,
              external_id: calendar.externalId,
              name: calendar.name,
              provider_color: calendar.color,
              enabled: calendar.enabled,
            })),
          ),
        );
      }
    },

    async upsertEvents(rows) {
      for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
        check(
          await supabase
            .from("external_events")
            .upsert(rows.slice(i, i + UPSERT_CHUNK), { onConflict: "source_calendar_id,external_id" }),
        );
      }
    },

    async deleteEventsSyncedBefore(sourceCalendarId, syncedAt) {
      check(
        await supabase
          .from("external_events")
          .delete()
          .eq("source_calendar_id", sourceCalendarId)
          .lt("synced_at", syncedAt),
      );
    },

    async deleteAllEvents(sourceCalendarId) {
      check(await supabase.from("external_events").delete().eq("source_calendar_id", sourceCalendarId));
    },

    async saveCredentials(sourceId, credentials) {
      check(
        await supabase
          .from("calendar_sources")
          .update({ credentials_encrypted: encryptSecret(credentials, { userId, sourceId }) })
          .eq("id", sourceId),
      );
    },

    async finish(sourceId, outcome) {
      check(
        await supabase
          .from("calendar_sources")
          .update(
            outcome.status === "connected"
              ? { status: "connected", last_synced_at: outcome.lastSyncedAt, last_error: null, sync_started_at: null }
              : { status: outcome.status, last_error: outcome.lastError, sync_started_at: null },
          )
          .eq("id", sourceId),
      );
    },
  };
}
