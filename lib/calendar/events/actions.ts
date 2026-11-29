"use server";

import { getCurrentUser } from "@/lib/auth/dal";
import { withExdate } from "@/lib/calendar/events/mappers";
import {
  deleteOccurrenceSchema,
  eventFormSchema,
  eventIdSchema,
  toEventRow,
  updateEventSchema,
  type DeleteOccurrenceInput,
  type EventFormValues,
  type EventIdInput,
  type UpdateEventInput,
} from "@/lib/calendar/events/schemas";
import { revalidateCalendarPaths } from "@/lib/calendar/revalidate";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { error: string | null };

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Neplatné údaje.";
}

export async function createEvent(input: EventFormValues): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = eventFormSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("events").insert({ user_id: user.id, ...toEventRow(parsed.data) });
  if (error) return { error: "Udalosť sa nepodarilo uložiť." };

  revalidateCalendarPaths();
  return { error: null };
}

/** Edits the whole series. Deleted occurrences (`exdates`) are kept. */
export async function updateEvent(input: UpdateEventInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateEventSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .update(toEventRow(parsed.data.values))
    .eq("id", parsed.data.id)
    .select("id");
  if (error) return { error: "Udalosť sa nepodarilo uložiť." };
  if (!data || data.length === 0) return { error: "Udalosť sa nenašla." };

  revalidateCalendarPaths();
  return { error: null };
}

export async function deleteEvent(input: EventIdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = eventIdSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("events").delete().eq("id", parsed.data.id);
  if (error) return { error: "Udalosť sa nepodarilo zmazať." };

  revalidateCalendarPaths();
  return { error: null };
}

/**
 * "Zmazať tento výskyt" — adds the occurrence's local start date to
 * `exdates` (idempotent: a repeated click adds nothing). Read-then-write;
 * the lost-update race with a second device is accepted for one user, the
 * same call as F4's habit logs.
 */
export async function deleteEventOccurrence(input: DeleteOccurrenceInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = deleteOccurrenceSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { data: event, error: readError } = await supabase
    .from("events")
    .select("exdates, rrule")
    .eq("id", parsed.data.id)
    .single();
  if (readError || !event) return { error: "Udalosť sa nenašla." };
  if (!event.rrule) return { error: "Udalosť sa neopakuje — zmaž ju celú." };

  const { error } = await supabase
    .from("events")
    .update({ exdates: withExdate(event.exdates, parsed.data.occurrenceDateISO) })
    .eq("id", parsed.data.id);
  if (error) return { error: "Výskyt sa nepodarilo zmazať." };

  revalidateCalendarPaths();
  return { error: null };
}
