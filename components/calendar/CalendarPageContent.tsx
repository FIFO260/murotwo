"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { AgendaView } from "@/components/calendar/AgendaView";
import { CheckupFormDialog } from "@/components/calendar/checkups/CheckupFormDialog";
import { CheckupsView } from "@/components/calendar/checkups/CheckupsView";
import { CalendarToolbar } from "@/components/calendar/CalendarToolbar";
import { EventFormDialog, type EventFormMode } from "@/components/calendar/EventFormDialog";
import { LayersPopover } from "@/components/calendar/LayersPopover";
import { MonthView } from "@/components/calendar/MonthView";
import { TimeGridView } from "@/components/calendar/TimeGridView";
import type { CalendarActions } from "@/components/calendar/types";
import { GlassCard } from "@/components/glass";
import { useShellSettings } from "@/components/providers/ShellSettingsProvider";
import { useRegisterCreateAction } from "@/components/layout/CreateActionProvider";
import { buildCalendarItems, ownEventTags } from "@/lib/calendar/calc/build";
import type { CalendarLayers } from "@/lib/calendar/calc/merge";
import { deleteVisit, logVisitFromEvent } from "@/lib/calendar/checkups/actions";
import type { CheckupView } from "@/lib/calendar/checkups/build";
import { daysInRange, getVisibleRange, isRangeWithin, shiftVisibleAnchor } from "@/lib/calendar/calc/view-range";
import { createEvent, deleteEvent, deleteEventOccurrence, updateEvent } from "@/lib/calendar/events/actions";
import { eventToFormValues, slotToFormValues } from "@/lib/calendar/events/form";
import type { EventFormValues } from "@/lib/calendar/events/schemas";
import { formatPeriodTitle } from "@/lib/calendar/format";
import { setCalendarPrefs } from "@/lib/calendar/prefs/actions";
import { syncAllSources, updateSourceCalendar } from "@/lib/calendar/sources/actions";
import type { CalendarData } from "@/lib/calendar/queries";
import {
  CALENDAR_ITEM_PARAM,
  CALENDAR_VIEWS,
  CALENDAR_VIEW_COOKIE,
  CHECKUPS_HREF,
  CHECKUPS_VIEW,
  calendarHref,
  parseCalendarParams,
  type CalendarView,
} from "@/lib/calendar/view";
import { addDaysISO } from "@/lib/dates";
import { useIsPhone } from "@/lib/hooks/useIsPhone";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { completeTask, reopenTask } from "@/lib/tasks/actions";
import { cn } from "@/lib/utils";

type DialogState = {
  open: boolean;
  key: string;
  mode: EventFormMode;
  values: EventFormValues;
  editingId: string | null;
};

/** Typing in a field, or a dialog/popover/menu is open — page shortcuts stand down. */
function shortcutsBlocked(event: KeyboardEvent): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return true;
  const target = event.target as HTMLElement | null;
  if (target?.closest("input, textarea, select, [contenteditable='true']")) return true;
  return document.querySelector("[role='dialog'], [role='menu'], [role='listbox']") !== null;
}

function persistView(view: CalendarView) {
  document.cookie = `${CALENDAR_VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * The calendar page. View + date live in the URL (`?pohlad=&datum=`), so
 * reload, links and Back work. The server loads a data window around the
 * date (lib/calendar/calc/view-range.ts#dataWindow); moving inside it only
 * updates the URL via the native History API (no round-trip), leaving it
 * navigates so the server loads the next window.
 */
export function CalendarPageContent({
  todayISO,
  defaultView,
  phoneHint,
  data,
  checkups,
}: {
  todayISO: string;
  /** Cookie-remembered view, or the desktop default. */
  defaultView: CalendarView;
  /** The request came from a phone (User-Agent): render the agenda before the viewport is known. */
  phoneHint: boolean;
  data: CalendarData;
  /** F8: preventive check-ups, most urgent first. */
  checkups: CheckupView[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isNavigating, startNavigation] = useTransition();
  // The viewport, or before hydration the server's User-Agent hint — one answer for every phone decision below.
  const compact = useIsPhone() || phoneHint;

  const params = parseCalendarParams(
    { pohlad: searchParams.get("pohlad"), datum: searchParams.get("datum") },
    { view: defaultView, todayISO },
  );
  // Phones show only the agenda (the owner, F7 block A): a 7-column week or a month grid doesn't fit 390 px, and the
  // phone view select is gone. The User-Agent hint covers the server render; the viewport covers the rest.
  const view: CalendarView = compact ? "agenda" : params.view;
  const anchorISO = params.anchorISO;
  // `?pohlad=prehliadky` shows the check-ups list instead of a date view (phones too, F8).
  const showCheckups = searchParams.get("pohlad") === CHECKUPS_VIEW;

  const [layers, setLayers] = useState<CalendarLayers>(data.layers);
  useEffect(() => {
    // Server truth wins after every refresh (another device, revalidation).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLayers(data.layers);
  }, [data.layers]);

  // Each opening gets a fresh key so the form body remounts with its own defaults.
  const dialogCounter = useRef(0);
  const [dialog, setDialog] = useState<DialogState>({
    open: false,
    key: "initial",
    mode: "create",
    values: slotToFormValues({ dateISO: todayISO }),
    editingId: null,
  });

  // `?nova=1` (command palette "Nová udalosť") opens the form once, then is dropped from the URL.
  useEffect(() => {
    if (searchParams.get("nova") !== "1") return;
    setDialog({
      open: true,
      key: `palette-${++dialogCounter.current}`,
      mode: "create",
      values: slotToFormValues({ dateISO: anchorISO }),
      editingId: null,
    });
    window.history.replaceState(null, "", calendarHref(params.view, anchorISO));
  }, [searchParams, anchorISO, params.view]);

  // `?udalost=` (Overview "Nadchádzajúce") opens that item's popover once; dropped from the URL on arrival.
  // Cleared after the first commit (the popover has opened by then), so a later remount doesn't reopen it.
  const [highlightedItemId, setHighlightedItemId] = useState(() => searchParams.get(CALENDAR_ITEM_PARAM));
  useEffect(() => {
    if (searchParams.get(CALENDAR_ITEM_PARAM) === null) return;
    window.history.replaceState(null, "", calendarHref(params.view, anchorISO));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHighlightedItemId(null);
  }, [searchParams, anchorISO, params.view]);

  const range = getVisibleRange(view, anchorISO, compact);
  const items = useMemo(
    () => buildCalendarItems({ ownEvents: data.ownEvents, external: data.external, tasks: data.tasks }, range, layers),
    [data.ownEvents, data.external, data.tasks, range.startISO, range.endISO, layers], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const tags = ownEventTags(data.ownEvents);
  const todayRange = getVisibleRange(view, todayISO, compact);

  function navigate(nextView: CalendarView, nextAnchorISO: string) {
    const href = calendarHref(nextView, nextAnchorISO);
    if (isRangeWithin(getVisibleRange(nextView, nextAnchorISO, compact), data.window)) {
      window.history.pushState(null, "", href);
    } else {
      startNavigation(() => router.push(href, { scroll: false }));
    }
  }

  function changeView(nextView: CalendarView) {
    persistView(nextView);
    navigate(nextView, anchorISO);
  }

  // The list needs no other data window — the check-ups always come with the page.
  const showCheckupsView = () => window.history.pushState(null, "", CHECKUPS_HREF);

  // "Nová prehliadka" / "Upraviť" — remounted per opening like the event form.
  const [checkupDialog, setCheckupDialog] = useState<{ open: boolean; key: string; editing: CheckupView | null }>({
    open: false,
    key: "checkup-initial",
    editing: null,
  });
  const openCheckupDialog = (editing: CheckupView | null) =>
    setCheckupDialog({ open: true, key: `checkup-${++dialogCounter.current}`, editing });

  // The control that opened the dialog, to return focus to on close.
  const returnFocusRef = useRef<{ element: Element | null; eventId: string | null }>({ element: null, eventId: null });

  function openDialog(mode: EventFormMode, values: EventFormValues, editingId: string | null = null) {
    returnFocusRef.current = { element: document.activeElement, eventId: editingId };
    setDialog({ open: true, key: `${mode}-${++dialogCounter.current}`, mode, values, editingId });
  }

  function updateLayers(next: CalendarLayers) {
    setLayers(next);
    void setCalendarPrefs(next).then((result) => {
      if (result.error) {
        toast.error(result.error);
        setLayers(data.layers);
      }
    });
  }

  // Optimistic on/off of external calendars until the revalidated data arrives.
  const [calendarOverrides, setCalendarOverrides] = useState<Record<string, boolean>>({});
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCalendarOverrides({});
  }, [data.calendars]);
  const externalLayers = data.calendars.map((calendar) => ({
    ...calendar,
    enabled: calendarOverrides[calendar.id] ?? calendar.enabled,
  }));

  function toggleExternalCalendar(calendarId: string, enabled: boolean) {
    setCalendarOverrides((current) => ({ ...current, [calendarId]: enabled }));
    void updateSourceCalendar({ id: calendarId, enabled }).then((result) => {
      if (!result.error) return;
      toast.error(result.error);
      setCalendarOverrides((current) => {
        const next = { ...current };
        delete next[calendarId];
        return next;
      });
    });
  }

  const { run: runSync, isPending: isSyncing } = useServerAction(syncAllSources, {
    successMessage: "Kalendáre synchronizované.",
  });
  const { run: runDeleteOccurrence } = useServerAction(deleteEventOccurrence, { successMessage: "Výskyt zmazaný." });
  const { run: runDeleteEvent } = useServerAction(deleteEvent, { successMessage: "Udalosť zmazaná." });
  const { run: runCompleteTask } = useServerAction(completeTask, { successMessage: "Úloha hotová." });
  const { run: runReopenTask } = useServerAction(reopenTask);
  const { run: runLogVisit } = useServerAction(logVisitFromEvent, { successMessage: "Návšteva zapísaná." });
  const { run: runUndoVisit } = useServerAction(deleteVisit, { successMessage: "Návšteva vrátená." });

  const findEvent = (eventId: string) => data.ownEvents.find((event) => event.id === eventId);

  const actions: CalendarActions = {
    onCreateAt: (slot) => openDialog("create", slotToFormValues(slot)),
    onEditEvent: (eventId) => {
      const event = findEvent(eventId);
      if (event) openDialog("edit", eventToFormValues(event), eventId);
    },
    onDuplicateEvent: (eventId) => {
      const event = findEvent(eventId);
      if (event) openDialog("duplicate", { ...eventToFormValues(event), title: `${event.title} (kópia)` });
    },
    onDeleteOccurrence: (eventId, occurrenceDateISO) => void runDeleteOccurrence({ id: eventId, occurrenceDateISO }),
    onDeleteSeries: (eventId) => void runDeleteEvent({ id: eventId }),
    onToggleTask: (taskId, done) => void (done ? runCompleteTask({ id: taskId }) : runReopenTask({ id: taskId })),
    onShowDay: (dateISO) => navigate("den", dateISO),
    checkups,
    onLogVisitFromEvent: (eventId) => void runLogVisit({ eventId }),
    onUndoVisit: (visitId) => void runUndoVisit({ id: visitId }),
    highlightedItemId,
  };

  /** "Objednať": a new one-off appointment for the check-up — on its due date if that's ahead, else tomorrow. */
  function bookCheckup(checkup: CheckupView) {
    const due = checkup.state.nextDueISO;
    const dateISO = due && due > todayISO ? due : addDaysISO(todayISO, 1);
    openDialog("create", {
      ...slotToFormValues({ dateISO }),
      title: checkup.name,
      location: checkup.place ?? "",
      checkupId: checkup.id,
    });
  }

  async function saveEvent(values: EventFormValues): Promise<{ error: string | null }> {
    const result = dialog.editingId ? await updateEvent({ id: dialog.editingId, values }) : await createEvent(values);
    if (!result.error) toast.success(dialog.mode === "edit" ? "Udalosť uložená." : "Udalosť vytvorená.");
    return result;
  }

  // The visible period, not always today — today when it's on screen (A17: power-user flag).
  const newEventDateISO = view === "den" ? anchorISO : todayISO >= range.startISO && todayISO < range.endISO ? todayISO : range.startISO;
  // The page's "+" (Fab / header), the toolbar's button and the N shortcut all open the same new-event dialog.
  const openNewEvent = () => openDialog("create", slotToFormValues({ dateISO: newEventDateISO }));
  // On the check-ups list the page's "+" adds a check-up instead (F8).
  const createLabel = showCheckups ? "Nová prehliadka" : "Nová udalosť";
  const openCreate = showCheckups ? () => openCheckupDialog(null) : openNewEvent;
  useRegisterCreateAction(createLabel, openCreate);

  // Plan §9 shortcuts: N new event, T today, ←/→ previous/next, 1–4 views.
  // Off in Nastavenia → single-key shortcuts stand down entirely (WCAG 2.1.4); chords stay.
  const { keyboardShortcuts } = useShellSettings();
  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!keyboardShortcuts || shortcutsBlocked(event)) return;
    const key = event.key.toLowerCase();
    const viewByDigit = CALENDAR_VIEWS[Number(key) - 1];
    if (key === "n") openCreate();
    else if (key === String(CALENDAR_VIEWS.length + 1)) showCheckupsView();
    else if (showCheckups && (key === "t" || key === "arrowleft" || key === "arrowright")) return;
    else if (key === "t") navigate(view, todayISO);
    else if (key === "arrowleft" || key === "arrowright") {
      // Arrows inside the month grid move between days instead.
      if ((event.target as HTMLElement).dataset.day) return;
      navigate(view, shiftVisibleAnchor(view, anchorISO, key === "arrowright" ? 1 : -1, compact));
    } else if (viewByDigit) changeView(viewByDigit);
    else return;
    event.preventDefault();
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => onShortcut(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const days = daysInRange(range);
  const title = formatPeriodTitle(view, anchorISO, range.startISO, addDaysISO(range.endISO, -1));

  return (
    <GlassCard className="flex h-auto flex-col gap-4 p-3 sm:p-5" aria-busy={isNavigating}>
      <CalendarToolbar
        view={view}
        showCheckups={showCheckups}
        onShowCheckups={showCheckupsView}
        onShowCalendar={() => navigate(params.view, anchorISO)}
        createLabel={createLabel}
        title={title}
        isCurrentPeriod={todayRange.startISO === range.startISO}
        onViewChange={changeView}
        onToday={() => navigate(view, todayISO)}
        onShift={(direction) => navigate(view, shiftVisibleAnchor(view, anchorISO, direction, compact))}
        onNewEvent={openCreate}
        layers={
          <LayersPopover
            layers={layers}
            tags={tags}
            external={externalLayers}
            onLayersChange={updateLayers}
            onExternalToggle={toggleExternalCalendar}
          />
        }
        onSync={data.hasSources ? () => void runSync() : undefined}
        isSyncing={isSyncing}
      />

      <div className={cn("transition-opacity", isNavigating && "opacity-50")}>
        {showCheckups && (
          <CheckupsView
            checkups={checkups}
            todayISO={todayISO}
            onCreate={() => openCheckupDialog(null)}
            onBook={bookCheckup}
            onEdit={openCheckupDialog}
          />
        )}
        {!showCheckups && view === "mesiac" && (
          <MonthView range={range} anchorISO={anchorISO} todayISO={todayISO} items={items} actions={actions} />
        )}
        {!showCheckups && (view === "tyzden" || view === "den") && (
          <TimeGridView key={range.startISO} days={days} todayISO={todayISO} items={items} actions={actions} />
        )}
        {!showCheckups && view === "agenda" && <AgendaView range={range} todayISO={todayISO} items={items} actions={actions} />}
      </div>

      <EventFormDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
        formKey={dialog.key}
        mode={dialog.mode}
        initialValues={dialog.values}
        isRecurringSeries={dialog.values.rrule !== ""}
        tags={tags}
        checkups={checkups.map((checkup) => ({ id: checkup.id, name: checkup.name }))}
        action={saveEvent}
        returnFocus={() => {
          // The opener if it's still there; else the edited event's block (the popover button that opened
          // the form is gone); else the toolbar's create button.
          const { element, eventId } = returnFocusRef.current;
          if (element instanceof HTMLElement && element.isConnected && element !== document.body) return element;
          const item = eventId && document.querySelector<HTMLElement>(`[data-calendar-item^="own:${eventId}:"]`);
          return item || document.querySelector<HTMLElement>('[aria-keyshortcuts="N"]');
        }}
      />
      <CheckupFormDialog
        open={checkupDialog.open}
        onOpenChange={(open) => setCheckupDialog((current) => ({ ...current, open }))}
        formKey={checkupDialog.key}
        editing={checkupDialog.editing}
        todayISO={todayISO}
      />
    </GlassCard>
  );
}
