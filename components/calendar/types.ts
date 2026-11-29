import type { CheckupView } from "@/lib/calendar/checkups/build";

/** Callbacks every calendar view forwards to items and empty slots. */
export type CalendarActions = {
  onCreateAt: (slot: { dateISO: string; minutes?: number; allDay?: boolean }) => void;
  onEditEvent: (eventId: string) => void;
  onDuplicateEvent: (eventId: string) => void;
  onDeleteOccurrence: (eventId: string, occurrenceDateISO: string) => void;
  onDeleteSeries: (eventId: string) => void;
  onToggleTask: (taskId: string, done: boolean) => void;
  onShowDay: (dateISO: string) => void;
  /** F8: check-ups, for an appointment's popover ("Bol som", "Vrátiť"). */
  checkups?: CheckupView[];
  onLogVisitFromEvent?: (eventId: string) => void;
  onUndoVisit?: (visitId: string) => void;
  /** Item whose popover opens on arrival (`?udalost=` from the Overview) — read once on mount. */
  highlightedItemId?: string | null;
};
