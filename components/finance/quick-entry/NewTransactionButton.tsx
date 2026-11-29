"use client";

import { Plus } from "lucide-react";

import { useQuickEntry } from "@/components/finance/quick-entry/QuickEntryProvider";
import { GlassButton } from "@/components/glass";

/** "Nová transakcia" on /financie/transakcie — the same quick entry as "+" (F6 QE); the full form is edit-only. */
export function NewTransactionButton() {
  const { openQuickEntry } = useQuickEntry();
  return (
    <GlassButton variant="primary" onClick={() => openQuickEntry()}>
      <Plus className="size-4" />
      Nová transakcia
    </GlassButton>
  );
}
