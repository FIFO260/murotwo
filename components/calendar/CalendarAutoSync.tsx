"use client";

import { useEffect } from "react";

import { syncStaleSources } from "@/lib/calendar/sources/actions";

/**
 * Refreshes external calendars older than 15 minutes once per mount of
 * /kalendar or the Overview (plan F5 §7, pattern of
 * RecurringPaymentsCatchUp). The action revalidates the calendar routes
 * when something synced, so fresh events appear without a reload. Silent:
 * a failing source shows its error on /kalendar/zdroje, not as a toast on
 * every visit. No sources = one cheap query, no provider call.
 */
export function CalendarAutoSync() {
  useEffect(() => {
    void syncStaleSources();
  }, []);

  return null;
}
