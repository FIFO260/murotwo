"use client";

import { useState } from "react";

import {
  GlassButton,
  GlassCheckbox,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassInput,
} from "@/components/glass";
import { toLocalISODate, todayInTimeZone } from "@/lib/dates";

/**
 * `onSubmit` is wired to setHabitLog({habitId, date, count}) by the caller (F4 plan §6) — same absolute-value
 * contract as the check-in controls, just for an arbitrary past date instead of today. The caller keys this
 * component by habit id, so switching habits always starts from fresh values.
 */
export function HabitBackfillDialog({
  targetCount,
  targetUnit,
  onSubmit,
}: {
  targetCount: number | null;
  targetUnit: string | null;
  onSubmit: (date: string, count: number) => void;
}) {
  const todayISO = toLocalISODate(todayInTimeZone());
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(todayISO);
  const [count, setCount] = useState(String(targetCount ?? 1));
  const [done, setDone] = useState(true);

  function reset() {
    setDate(todayISO);
    setCount(String(targetCount ?? 1));
    setDone(true);
  }

  return (
    <GlassDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
    >
      <GlassDialogTrigger asChild>
        <GlassButton variant="secondary" type="button">
          Doplniť spätne
        </GlassButton>
      </GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="mb-4 text-base font-semibold">Doplniť spätne</GlassDialogTitle>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(date, targetCount === null ? (done ? 1 : 0) : Number(count));
            setOpen(false);
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm text-text-secondary">
            Dátum
            {/* max: backfill is for days already lived — a future day would pre-satisfy the streak. */}
            <GlassInput type="date" value={date} max={todayISO} onChange={(event) => setDate(event.target.value)} required />
          </label>
          {targetCount === null ? (
            <label className="flex items-center gap-2.5 text-sm text-text-secondary">
              <GlassCheckbox checked={done} onCheckedChange={(checked) => setDone(checked === true)} />
              Splnené
            </label>
          ) : (
            <label className="flex flex-col gap-1.5 text-sm text-text-secondary">
              {targetUnit ? `Počet (${targetUnit})` : "Počet"}
              <GlassInput type="number" min={0} value={count} onChange={(event) => setCount(event.target.value)} required />
            </label>
          )}
          <div className="flex justify-end gap-2">
            <GlassDialogClose asChild>
              <GlassButton variant="ghost" type="button">
                Zrušiť
              </GlassButton>
            </GlassDialogClose>
            <GlassButton type="submit">Uložiť</GlassButton>
          </div>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
