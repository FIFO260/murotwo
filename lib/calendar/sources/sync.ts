import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isStale } from "@/lib/calendar/calc/sync";
import { getProvider } from "@/lib/calendar/providers/registry";
import { ProviderError } from "@/lib/calendar/providers/types";
import { loadSourcesForSync, type SourceForSync } from "@/lib/calendar/sources/queries";
import { runSourceSync, type SyncResult } from "@/lib/calendar/sync/engine";
import { createSupabaseSyncStore } from "@/lib/calendar/sync/supabase-store";
import { decryptSecret, rewrapSecret } from "@/lib/crypto/secrets";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/types/database";

/**
 * Key rotation (ENCRYPTION_KEY_PREVIOUS set): stores the source's secret
 * re-encrypted with the current key. Only if the row still holds what was
 * loaded — a parallel sync may have saved refreshed credentials meanwhile.
 * Best effort: anything left over is picked up by the next sync, and a secret
 * neither key opens is reported by the sync itself.
 */
async function rewrapCredentials(supabase: SupabaseClient<Database>, userId: string, source: SourceForSync) {
  let rewrapped: string | null;
  try {
    rewrapped = rewrapSecret(source.credentialsEncrypted, { userId, sourceId: source.id });
  } catch {
    return;
  }
  if (rewrapped === null) return;
  await supabase
    .from("calendar_sources")
    .update({ credentials_encrypted: rewrapped })
    .eq("id", source.id)
    .eq("credentials_encrypted", source.credentialsEncrypted);
}

export type SyncSummary = {
  synced: number;
  failed: number;
  /** First failure's sanitized message, for the toast. */
  error: string | null;
};

/**
 * Syncs the user's enabled sources whose provider is implemented: `stale`
 * only those older than 15 minutes (auto-sync), `all` every one (button),
 * or just `sourceId`. Sources run in parallel, each holding its own lease;
 * with no sources this is one cheap query and no provider call.
 */
export async function syncSources(
  userId: string,
  options: { mode: "stale" | "all"; sourceId?: string },
): Promise<SyncSummary> {
  const supabase = await createClient();
  const nowISO = new Date().toISOString();
  const todayISO = toLocalISODate(todayInTimeZone());
  const store = createSupabaseSyncStore(supabase, userId);

  const sources = (await loadSourcesForSync(supabase, options.sourceId)).filter(
    (source) => getProvider(source.provider) && (options.mode === "all" || isStale(source.lastSyncedAt, nowISO)),
  );

  await Promise.all(sources.map((source) => rewrapCredentials(supabase, userId, source)));

  const results: SyncResult[] = await Promise.all(
    sources.map((source) =>
      runSourceSync({
        store,
        source: { id: source.id, userId },
        nowISO,
        todayISO,
        open: () => {
          let credentials: string;
          try {
            credentials = decryptSecret(source.credentialsEncrypted, { userId, sourceId: source.id });
          } catch {
            // Lost/rotated ENCRYPTION_KEY or a damaged row: only reconnecting helps.
            throw new ProviderError("auth");
          }
          return getProvider(source.provider)!.open(credentials);
        },
      }),
    ),
  );

  const failures = results.filter((result) => result.outcome === "failed");
  return {
    synced: results.filter((result) => result.outcome === "synced").length,
    failed: failures.length,
    error: failures[0]?.message ?? null,
  };
}
