"use client";

import { useEffect } from "react";

import { catchUpRecurringPayments } from "@/lib/finance/recurring/actions";

/**
 * Fires once per mount of the authenticated shell — picks up any active
 * auto-mode recurring payments whose next_due has passed, regardless of
 * which page the owner opens first. Silent: no toast, no visible UI; a
 * failure here isn't worth surfacing and blocking the rest of the app.
 */
export function RecurringPaymentsCatchUp() {
  useEffect(() => {
    void catchUpRecurringPayments();
  }, []);

  return null;
}
