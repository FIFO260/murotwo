"use client";

import { ChevronLeft, ChevronRight, Plus, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";

import {
  GlassButton,
  GlassSegmented,
  GlassSegmentedItem,
} from "@/components/glass";
import {
  CALENDAR_VIEWS,
  CALENDAR_VIEW_LABELS,
  CHECKUPS_LABEL,
  CHECKUPS_VIEW,
  type CalendarView,
} from "@/lib/calendar/view";
import { cn } from "@/lib/utils";

export function CalendarToolbar({
  view,
  showCheckups,
  onShowCheckups,
  onShowCalendar,
  createLabel,
  title,
  isCurrentPeriod,
  onViewChange,
  onToday,
  onShift,
  onNewEvent,
  onSync,
  isSyncing,
  layers,
}: {
  view: CalendarView;
  /** The "Prehliadky" list is showing instead of a date view (F8). */
  showCheckups: boolean;
  onShowCheckups: () => void;
  /** Phones: back from Prehliadky to the agenda (without changing the remembered desktop view). */
  onShowCalendar: () => void;
  createLabel: string;
  title: string;
  isCurrentPeriod: boolean;
  onViewChange: (view: CalendarView) => void;
  onToday: () => void;
  onShift: (direction: 1 | -1) => void;
  onNewEvent: () => void;
  /** Hidden when no external source is connected — there's nothing to sync. */
  onSync?: () => void;
  isSyncing?: boolean;
  layers: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      {/* Phones show only the agenda — plus the check-ups list as its one sibling (F8). */}
      <GlassSegmented
        aria-label="Zobrazenie"
        value={showCheckups ? CHECKUPS_VIEW : "agenda"}
        onValueChange={(next) => (next === CHECKUPS_VIEW ? onShowCheckups() : onShowCalendar())}
        className="grid grid-cols-2 sm:hidden"
      >
        <GlassSegmentedItem value="agenda" className="touch-target">
          {CALENDAR_VIEW_LABELS.agenda}
        </GlassSegmentedItem>
        <GlassSegmentedItem value={CHECKUPS_VIEW} className="touch-target">
          {CHECKUPS_LABEL}
        </GlassSegmentedItem>
      </GlassSegmented>

      {showCheckups ? (
        <h2 className="font-display text-base font-semibold text-text-primary max-sm:sr-only sm:text-lg">
          Preventívne prehliadky
        </h2>
      ) : (
      <div className="flex items-center gap-2">
        <GlassButton variant="secondary" className="px-3" onClick={onToday} disabled={isCurrentPeriod} title="Dnes (T)" aria-keyshortcuts="T">
          Dnes
        </GlassButton>
        <div className="flex">
          <GlassButton variant="icon" onClick={() => onShift(-1)} aria-label="Predchádzajúce obdobie" title="Predchádzajúce (←)" aria-keyshortcuts="ArrowLeft">
            <ChevronLeft className="size-5" aria-hidden />
          </GlassButton>
          <GlassButton variant="icon" onClick={() => onShift(1)} aria-label="Nasledujúce obdobie" title="Nasledujúce (→)" aria-keyshortcuts="ArrowRight">
            <ChevronRight className="size-5" aria-hidden />
          </GlassButton>
        </div>
        <h2 className="min-w-0 text-balance font-display text-base font-semibold tabular-nums text-text-primary sm:text-lg" aria-live="polite">
          {title}
        </h2>
      </div>
      )}

      {/* Phones: one row of icon buttons — phones show only the agenda, so there's no view switch there (F7 A). */}
      {/* On the check-ups list a phone would show only "+" here — the floating + already is that button. */}
      <div className={cn("flex items-center gap-2 sm:flex-wrap", showCheckups && "max-sm:hidden")}>
        <GlassSegmented
          aria-label="Zobrazenie"
          value={showCheckups ? CHECKUPS_VIEW : view}
          onValueChange={(next) => (next === CHECKUPS_VIEW ? onShowCheckups() : onViewChange(next as CalendarView))}
          className="max-sm:hidden"
        >
          {CALENDAR_VIEWS.map((option, index) => (
            <GlassSegmentedItem
              key={option}
              value={option}
              className="px-2.5 sm:px-3"
              title={`${CALENDAR_VIEW_LABELS[option]} (${index + 1})`}
              aria-keyshortcuts={String(index + 1)}
            >
              {CALENDAR_VIEW_LABELS[option]}
            </GlassSegmentedItem>
          ))}
          <GlassSegmentedItem
            value={CHECKUPS_VIEW}
            className="px-2.5 sm:px-3"
            title={`${CHECKUPS_LABEL} (${CALENDAR_VIEWS.length + 1})`}
            aria-keyshortcuts={String(CALENDAR_VIEWS.length + 1)}
          >
            {CHECKUPS_LABEL}
          </GlassSegmentedItem>
        </GlassSegmented>
        {!showCheckups && layers}
        {onSync && !showCheckups && (
          <GlassButton variant="icon" onClick={onSync} disabled={isSyncing} aria-label="Synchronizovať externé kalendáre">
            <RefreshCw className={cn("size-4", isSyncing && "motion-safe:animate-spin")} aria-hidden />
          </GlassButton>
        )}
        {/* Desktop and tablet only: on phones the floating + is this button (same action via CreateActionProvider). */}
        <GlassButton
          onClick={onNewEvent}
          className="ml-auto max-sm:hidden lg:ml-0"
          title={`${createLabel} (N)`}
          aria-keyshortcuts="N"
        >
          <Plus className="size-4" aria-hidden />
          <span>{createLabel}</span>
        </GlassButton>
      </div>
    </div>
  );
}
