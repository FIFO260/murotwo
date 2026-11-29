"use client";

import { useEffect } from "react";

import { refreshPricesOnOpen } from "@/lib/finance/investments/actions";

/**
 * Brings ETF closes up to date when Prehľad opens (F7 block J, like CalendarAutoSync). Silent: a missing or
 * refused key shows as the portfolio card's quiet note, not as a toast on every visit. The server checks each
 * symbol at most once a day, so this costs nothing after the first visit.
 */
export function InvestmentPricesAutoRefresh() {
  useEffect(() => {
    void refreshPricesOnOpen();
  }, []);

  return null;
}
