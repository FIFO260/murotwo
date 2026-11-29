"use server";

import { randomUUID } from "node:crypto";

import { getCurrentUser } from "@/lib/auth/dal";
import { syncWindow } from "@/lib/calendar/calc/view-range";
import { appleProvider } from "@/lib/calendar/providers/apple";
import { appleConnectError, normalizeAppPassword, serializeAppleCredentials } from "@/lib/calendar/providers/apple-shared";
import { parseICalEvents } from "@/lib/calendar/providers/ical-parse";
import { fetchIcsFeed } from "@/lib/calendar/providers/ics";
import { revalidateCalendarPaths } from "@/lib/calendar/revalidate";
import { icsConnectError, maskIcsUrl, normalizeIcsUrl } from "@/lib/calendar/sources/ics";
import {
  type ConnectAppleInput,
  connectAppleSchema,
  type ConnectIcsInput,
  connectIcsSchema,
  type RenameSourceInput,
  renameSourceSchema,
  type SetSourceEnabledInput,
  setSourceEnabledSchema,
  type SourceIdInput,
  sourceIdSchema,
  type UpdateSourceCalendarInput,
  updateSourceCalendarSchema,
} from "@/lib/calendar/sources/schemas";
import { syncSources, type SyncSummary } from "@/lib/calendar/sources/sync";
import { encryptSecret } from "@/lib/crypto/secrets";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { error: string | null };
type SyncActionResult = ActionResult & { summary: SyncSummary | null };

const NOT_SIGNED_IN = "Nie si prihlásený.";
const MAX_ICS_SOURCES = 20;

/** Turns a whole source on/off. Off hides its events (cache kept) and stops syncing it. */
export async function setSourceEnabled(input: SetSourceEnabledInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = setSourceEnabledSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatný zdroj." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("calendar_sources")
    .update({ enabled: parsed.data.enabled })
    .eq("id", parsed.data.id)
    .select("id");
  if (error) return { error: "Zdroj sa nepodarilo uložiť." };
  if (data.length === 0) return { error: "Zdroj sa nenašiel." };

  if (parsed.data.enabled) await syncSources(user.id, { mode: "stale", sourceId: parsed.data.id }).catch(() => null);
  revalidateCalendarPaths();
  return { error: null };
}

/**
 * Switches one calendar on/off or sets its palette colour. Off clears its
 * cached events right away; on fetches them in the same request, so the
 * calendar fills in without waiting for the next auto-sync.
 */
export async function updateSourceCalendar(input: UpdateSourceCalendarInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = updateSourceCalendarSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatné nastavenie kalendára." };
  const { id, enabled, color } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("calendar_source_calendars")
    .update({ ...(enabled !== undefined && { enabled }), ...(color !== undefined && { color }) })
    .eq("id", id)
    .select("source_id");
  if (error) return { error: "Kalendár sa nepodarilo uložiť." };
  if (data.length === 0) return { error: "Kalendár sa nenašiel." };

  if (enabled === false) {
    await supabase.from("external_events").delete().eq("source_calendar_id", id);
  } else if (enabled === true) {
    const summary = await syncSources(user.id, { mode: "all", sourceId: data[0].source_id }).catch(() => null);
    if (summary?.error) {
      revalidateCalendarPaths();
      return { error: summary.error };
    }
  }
  revalidateCalendarPaths();
  return { error: null };
}

/**
 * Removes a source with its calendars and cached events (FK cascade).
 * Providers that can revoke access (Google) do it here from block G on.
 */
export async function disconnectSource(input: SourceIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = sourceIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatný zdroj." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("calendar_sources").delete().eq("id", parsed.data.id).select("id");
  if (error) return { error: "Zdroj sa nepodarilo odpojiť." };
  if (data.length === 0) return { error: "Zdroj sa nenašiel." };

  revalidateCalendarPaths();
  return { error: null };
}

/** Own name for a source's card (F7 block L); empty clears it, so the feed's own name shows again. */
export async function renameSource(input: RenameSourceInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = renameSourceSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatný názov." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("calendar_sources")
    .update({ display_name: parsed.data.displayName || null })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || !data?.length) return { error: "Názov sa nepodarilo uložiť." };
  revalidateCalendarPaths();
  return { error: null };
}

/**
 * Adds an `.ics` subscription (plan F5 P4), or with `sourceId` replaces
 * the link of an existing one ("Pripojiť znova" — calendars, colours and
 * switches are kept). The feed must download and parse before anything is
 * saved; the URL — usually carrying an access token — is stored only
 * encrypted, the UI gets the masked label. Synced right away so its events
 * show up without waiting for auto-sync.
 */
export async function connectIcs(input: ConnectIcsInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = connectIcsSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatný odkaz." };
  const url = normalizeIcsUrl(parsed.data.url);
  if (!url) return { error: "Odkaz musí začínať https:// alebo webcal://." };

  const supabase = await createClient();
  const existingId = parsed.data.sourceId;
  if (existingId) {
    const { data: existing } = await supabase
      .from("calendar_sources")
      .select("id")
      .eq("id", existingId)
      .eq("provider", "ics")
      .maybeSingle();
    if (!existing) return { error: "Odber sa nenašiel." };
  } else {
    const { count, error: countError } = await supabase
      .from("calendar_sources")
      .select("id", { count: "exact", head: true })
      .eq("provider", "ics");
    if (countError) return { error: "Odber sa nepodarilo pridať." };
    if ((count ?? 0) >= MAX_ICS_SOURCES) return { error: `Odberov môže byť najviac ${MAX_ICS_SOURCES}.` };
  }

  try {
    parseICalEvents(await fetchIcsFeed(url.href), syncWindow(toLocalISODate(todayInTimeZone())));
  } catch (error) {
    return { error: icsConnectError(error) };
  }

  const id = existingId ?? randomUUID();
  let credentials: string;
  try {
    credentials = encryptSecret(url.href, { userId: user.id, sourceId: id });
  } catch {
    return { error: "Odber sa nepodarilo uložiť — chýba šifrovací kľúč na serveri." };
  }
  const { error } = existingId
    ? await supabase
        .from("calendar_sources")
        .update({
          account_label: maskIcsUrl(url),
          credentials_encrypted: credentials,
          status: "connected",
          last_error: null,
          enabled: true,
        })
        .eq("id", id)
    : await supabase.from("calendar_sources").insert({
        id,
        user_id: user.id,
        provider: "ics",
        account_label: maskIcsUrl(url),
        display_name: parsed.data.displayName || null,
        credentials_encrypted: credentials,
      });
  if (error) return { error: "Odber sa nepodarilo uložiť." };

  await syncSources(user.id, { mode: "all", sourceId: id }).catch(() => null);
  revalidateCalendarPaths();
  return { error: null };
}

/**
 * Connects Apple iCloud with an Apple ID + app-specific password (plan F5
 * P2), or replaces the credentials of the existing Apple source (reconnect
 * after "Treba znova pripojiť" — one Apple account per user). The login is
 * tried before anything is saved; the password is stored only encrypted
 * and never sent back to the client.
 */
export async function connectApple(input: ConnectAppleInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = connectAppleSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };
  const appleId = parsed.data.appleId;
  const credentials = serializeAppleCredentials({ appleId, appPassword: normalizeAppPassword(parsed.data.appPassword)! });

  try {
    await appleProvider.open(credentials).listCalendars();
  } catch (error) {
    return { error: appleConnectError(error) };
  }

  const supabase = await createClient();
  const { data: existing, error: findError } = await supabase
    .from("calendar_sources")
    .select("id")
    .eq("provider", "apple")
    .maybeSingle();
  if (findError) return { error: "Apple iCloud sa nepodarilo uložiť." };

  const id = existing?.id ?? randomUUID();
  let encrypted: string;
  try {
    encrypted = encryptSecret(credentials, { userId: user.id, sourceId: id });
  } catch {
    return { error: "Apple iCloud sa nepodarilo uložiť — chýba šifrovací kľúč na serveri." };
  }
  const { error } = existing
    ? await supabase
        .from("calendar_sources")
        .update({
          account_label: appleId,
          credentials_encrypted: encrypted,
          status: "connected",
          last_error: null,
          enabled: true,
        })
        .eq("id", id)
    : await supabase.from("calendar_sources").insert({
        id,
        user_id: user.id,
        provider: "apple",
        account_label: appleId,
        credentials_encrypted: encrypted,
      });
  if (error) return { error: "Apple iCloud sa nepodarilo uložiť." };

  await syncSources(user.id, { mode: "all", sourceId: id }).catch(() => null);
  revalidateCalendarPaths();
  return { error: null };
}

async function runSync(options: { mode: "stale" | "all"; sourceId?: string }): Promise<SyncActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN, summary: null };
  try {
    const summary = await syncSources(user.id, options);
    if (summary.synced + summary.failed > 0) revalidateCalendarPaths();
    return { error: summary.error, summary };
  } catch {
    return { error: "Synchronizácia zlyhala.", summary: null };
  }
}

/** Auto-sync on /kalendar and Overview: only sources older than 15 minutes. */
export async function syncStaleSources(): Promise<SyncActionResult> {
  return runSync({ mode: "stale" });
}

/** The Synchronizovať button: every enabled source, still respecting running leases. */
export async function syncAllSources(): Promise<SyncActionResult> {
  return runSync({ mode: "all" });
}

export async function syncSource(input: SourceIdInput): Promise<SyncActionResult> {
  const parsed = sourceIdSchema.safeParse(input);
  if (!parsed.success) return { error: "Neplatný zdroj.", summary: null };
  return runSync({ mode: "all", sourceId: parsed.data.id });
}
