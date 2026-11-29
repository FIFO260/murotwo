"use server";

import { getCurrentUser } from "@/lib/auth/dal";
import {
  createCheckupSchema,
  idSchema,
  isNotAfter,
  logVisitFromEventSchema,
  logVisitSchema,
  updateCheckupSchema,
  type CreateCheckupInput,
  type IdInput,
  type LogVisitFromEventInput,
  type LogVisitInput,
  type UpdateCheckupInput,
} from "@/lib/calendar/checkups/schemas";
import { revalidateCalendarPaths } from "@/lib/calendar/revalidate";
import { todayInTimeZone, toLocalISODate, toLocalISODateFromInstant } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { error: string | null };

const UNIQUE_VIOLATION = "23505";

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Neplatné údaje.";
}

function todayISO(): string {
  return toLocalISODate(todayInTimeZone());
}

function toRow(values: { name: string; doctor: string | null; place: string | null; intervalMonths: number; remindDaysBefore: number }) {
  return {
    name: values.name,
    doctor: values.doctor,
    place: values.place,
    interval_months: values.intervalMonths,
    remind_days_before: values.remindDaysBefore,
  };
}

export async function createCheckup(input: CreateCheckupInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = createCheckupSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { lastVisitISO, ...values } = parsed.data;
  if (lastVisitISO !== "" && !isNotAfter(lastVisitISO, todayISO())) {
    return { error: "Posledná návšteva nemôže byť v budúcnosti." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("checkups")
    .insert({ user_id: user.id, ...toRow(values) })
    .select("id")
    .single();
  if (error || !data) return { error: "Prehliadku sa nepodarilo uložiť." };

  if (lastVisitISO !== "") {
    const visit = await supabase
      .from("checkup_visits")
      .insert({ user_id: user.id, checkup_id: data.id, visited_on: lastVisitISO });
    if (visit.error) {
      // Don't leave a half-made check-up behind.
      await supabase.from("checkups").delete().eq("id", data.id);
      return { error: "Prehliadku sa nepodarilo uložiť." };
    }
  }

  revalidateCalendarPaths();
  return { error: null };
}

export async function updateCheckup(input: UpdateCheckupInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = updateCheckupSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("checkups")
    .update(toRow(parsed.data.values))
    .eq("id", parsed.data.id)
    .select("id");
  if (error) return { error: "Prehliadku sa nepodarilo uložiť." };
  if (!data || data.length === 0) return { error: "Prehliadka sa nenašla." };

  revalidateCalendarPaths();
  return { error: null };
}

/** Visits go with it (cascade); booked appointments stay in the calendar as ordinary events. */
export async function deleteCheckup(input: IdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("checkups").delete().eq("id", parsed.data.id);
  if (error) return { error: "Prehliadku sa nepodarilo zmazať." };

  revalidateCalendarPaths();
  return { error: null };
}

/** "Bol som" from the list, with a date (default today in the UI). */
export async function logVisit(input: LogVisitInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = logVisitSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  if (!isNotAfter(parsed.data.visitedOnISO, todayISO())) return { error: "Návšteva nemôže byť v budúcnosti." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("checkup_visits")
    .insert({ user_id: user.id, checkup_id: parsed.data.checkupId, visited_on: parsed.data.visitedOnISO });
  if (error?.code === UNIQUE_VIOLATION) return { error: "Návšteva v tento deň už je zapísaná." };
  if (error) return { error: "Návštevu sa nepodarilo zapísať." };

  revalidateCalendarPaths();
  return { error: null };
}

/**
 * "Bol som" on an appointment — only once it has started (F8 decision 2).
 * The visit gets the appointment's local date and remembers the event.
 */
export async function logVisitFromEvent(input: LogVisitFromEventInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = logVisitFromEventSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { data: event, error: readError } = await supabase
    .from("events")
    .select("checkup_id, all_day, start_at, start_date")
    .eq("id", parsed.data.eventId)
    .maybeSingle();
  if (readError || !event) return { error: "Termín sa nenašiel." };
  if (!event.checkup_id) return { error: "Tento termín nepatrí k žiadnej prehliadke." };

  const started = event.all_day
    ? event.start_date !== null && event.start_date <= todayISO()
    : event.start_at !== null && new Date(event.start_at).getTime() <= Date.now();
  if (!started) return { error: "Návštevu zapíšeš až od začiatku termínu." };
  const visitedOn = event.all_day ? event.start_date! : toLocalISODateFromInstant(event.start_at!);

  const { error } = await supabase.from("checkup_visits").insert({
    user_id: user.id,
    checkup_id: event.checkup_id,
    visited_on: visitedOn,
    event_id: parsed.data.eventId,
  });
  if (error?.code === UNIQUE_VIOLATION) return { error: "Táto návšteva už je zapísaná." };
  if (error) return { error: "Návštevu sa nepodarilo zapísať." };

  revalidateCalendarPaths();
  return { error: null };
}

/** "Vrátiť" — removes one visit; the next due date recalculates from the remaining ones. */
export async function deleteVisit(input: IdInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Nie si prihlásený." };

  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.from("checkup_visits").delete().eq("id", parsed.data.id);
  if (error) return { error: "Návštevu sa nepodarilo vrátiť." };

  revalidateCalendarPaths();
  return { error: null };
}
