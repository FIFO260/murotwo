import "server-only";

import { connection } from "next/server";
import { cache } from "react";

import { buildCheckupViews, type CheckupView } from "@/lib/calendar/checkups/build";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

/** Every check-up with its visits and open appointments, most urgent first (RLS: own rows only). */
export const getCheckups = cache(async (): Promise<CheckupView[]> => {
  // "now" before the first Supabase call — connection() first (Cache Components rule).
  await connection();
  const now = new Date();
  const todayISO = toLocalISODate(todayInTimeZone());

  const supabase = await createClient();
  const [checkups, visits, appointments] = await Promise.all([
    supabase.from("checkups").select("id, name, doctor, place, interval_months, remind_days_before"),
    supabase.from("checkup_visits").select("id, checkup_id, visited_on, event_id"),
    supabase.from("events").select("id, checkup_id, all_day, start_at, start_date").not("checkup_id", "is", null),
  ]);
  if (checkups.error) throw checkups.error;
  if (visits.error) throw visits.error;
  if (appointments.error) throw appointments.error;

  return buildCheckupViews({ checkups: checkups.data, visits: visits.data, appointments: appointments.data }, now, todayISO);
});
