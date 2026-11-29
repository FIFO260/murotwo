"use client";

import { ChevronUp, Moon } from "lucide-react";
import { useEffect, useState, type MouseEvent } from "react";

import { CalendarItemPopover } from "@/components/calendar/CalendarItemPopover";
import { ItemKindIcon } from "@/components/calendar/TaskIcon";
import { tintStyle } from "@/components/calendar/itemStyle";
import type { CalendarActions } from "@/components/calendar/types";
import type { CalendarItem } from "@/lib/calendar/calc/items";
import { layoutDayRow, layoutTimedDay } from "@/lib/calendar/calc/layout";
import { splitIntoDaySegments } from "@/lib/calendar/calc/segments";
import { WEEKDAY_HEADERS, formatClock, formatItemLabel, formatLongDay, formatTimeRange } from "@/lib/calendar/format";
import { MINUTES_PER_DAY, instantToWall } from "@/lib/calendar/time";
import { addDaysISO, parseIsoDateLocal } from "@/lib/dates";
import { useIsPhone } from "@/lib/hooks/useIsPhone";
import { cn } from "@/lib/utils";

/** ~48px per hour — busy-day density chosen at shape (A7). */
const HOUR_HEIGHT = 48;
/**
 * Hours before this fold away behind a toggle unless something happens in
 * them. Replaces the old inner scroller that opened at 7:00 — it scrolled
 * inside a page that scrolls too (A17); now the page is the only scroller.
 */
const DAY_START_HOUR = 7;
const SLOT_MINUTES = 30;
/** The "celý deň" row shows up to 3 bars; more → "+N" (opens that day). */
const ALL_DAY_ROWS = 3;
/** Taller on phones, where the 22px bars were the smallest tap targets on the page (A17). */
const ALL_DAY_ROW_HEIGHT = "var(--all-day-row)";

function weekdayIndex(dayISO: string): number {
  return (parseIsoDateLocal(dayISO).getDay() + 6) % 7;
}

function useNowMinutes(): { dateISO: string; minutes: number } | null {
  // null until mounted — the server must not render a "now" it can't know
  // the client agrees with (hydration rule from F1).
  const [now, setNow] = useState<{ dateISO: string; minutes: number } | null>(null);
  useEffect(() => {
    const tick = () => setNow(instantToWall(new Date().toISOString()));
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function TimeGridView({
  days,
  todayISO,
  items,
  actions,
}: {
  days: string[];
  todayISO: string;
  items: CalendarItem[];
  actions: CalendarActions;
}) {
  const now = useNowMinutes();
  const isPhone = useIsPhone();
  const [showNight, setShowNight] = useState(false);
  const byId = new Map(items.map((item) => [item.id, item]));
  const timedItems = items.filter((item) => !item.allDay);
  const allDay = layoutDayRow(
    items.filter((item) => item.allDay),
    days[0],
    days.length,
    ALL_DAY_ROWS,
  );
  const allDayRows = Math.max(1, ...allDay.bars.map((bar) => bar.row + 1), allDay.hiddenByDay.some(Boolean) ? ALL_DAY_ROWS : 0);

  // Stacking buries the covered block's time in a narrow column (A17
  // critique) — only the single-day view is wide enough for it.
  const segmentsByDay = days.map((dayISO) =>
    layoutTimedDay(
      timedItems.flatMap((item) => splitIntoDaySegments(item, { startISO: dayISO, endISO: addDaysISO(dayISO, 1) })),
      20,
      days.length > 1 || isPhone ? "columns" : "stack",
    ),
  );
  const earliestHour = Math.min(
    DAY_START_HOUR,
    ...segmentsByDay.flat().map((segment) => Math.floor(segment.startMinutes / 60)),
  );
  const startHour = showNight ? 0 : earliestHour;
  const startMinutes = startHour * 60;
  const hours = Array.from({ length: 24 - startHour }, (_, index) => startHour + index);

  function slotFromClick(event: MouseEvent<HTMLDivElement>, dayISO: string) {
    if (event.target !== event.currentTarget) return;
    const minutes =
      startMinutes + Math.floor(((event.nativeEvent.offsetY / HOUR_HEIGHT) * 60) / SLOT_MINUTES) * SLOT_MINUTES;
    actions.onCreateAt({ dateISO: dayISO, minutes: Math.min(minutes, MINUTES_PER_DAY - SLOT_MINUTES) });
  }

  const columns = `3.5rem repeat(${days.length}, minmax(0, 1fr))`;
  const canOpenDay = days.length > 1;

  return (
    <div className="flex flex-col">
      {/* Day headers + all-day row stay in view while the page scrolls the hours — parked just under the
          sticky Topbar (top-3 + its 4rem height + an 0.5rem gap). Opaque, not glass: events scrolling
          under it ghosted through glass-solid (0.85) and even 0.95; a blur here would nest blur in the card's. */}
      <div className="sticky top-[5.25rem] z-[25] -mx-1 rounded-glass-sm bg-[rgb(10_10_16)] px-1 pt-1">
        <div className="grid pb-2" style={{ gridTemplateColumns: columns }}>
          <div />
          {days.map((dayISO) => {
            const isToday = dayISO === todayISO;
            return (
              <button
                key={dayISO}
                type="button"
                onClick={() => actions.onShowDay(dayISO)}
                disabled={!canOpenDay}
                className="flex items-center justify-center gap-1.5 rounded-glass-sm py-1 text-sm hover:bg-white/[0.06] disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <span className={isToday ? "text-accent" : "text-text-muted"}>{WEEKDAY_HEADERS[weekdayIndex(dayISO)]}</span>
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full font-display tabular-nums",
                    isToday ? "bg-accent font-semibold text-accent-foreground" : "text-text-primary",
                  )}
                >
                  {Number(dayISO.slice(8))}
                </span>
                {/* After the visible "Po 23", not instead of it: the name has to contain what's on screen
                    (WCAG 2.5.3, axe label-content-name-mismatch — F7 block A). */}
                <span className="sr-only">{`, ${formatLongDay(dayISO)} — otvoriť deň`}</span>
              </button>
            );
          })}
        </div>

        {/* All-day row — multi-day items are ONE continuous bar (shape A7 review). */}
        <div
          className="grid gap-x-px gap-y-0.5 pb-2 [--all-day-row:2rem] sm:[--all-day-row:1.375rem]"
          style={{ gridTemplateColumns: columns, gridTemplateRows: `repeat(${allDayRows}, ${ALL_DAY_ROW_HEIGHT})` }}
        >
          <div
            className="pr-2 pt-1 text-right text-[0.6875rem] leading-tight text-text-muted"
            style={{ gridColumn: 1, gridRow: `1 / span ${allDayRows}` }}
          >
            celý deň
          </div>
          {days.map((dayISO, col) => (
            <button
              key={dayISO}
              type="button"
              aria-label={`${formatLongDay(dayISO)} — pridať celodennú udalosť`}
              // Mouse shortcut only — the keyboard creates with N (A17: 7 extra tab stops before any event).
              tabIndex={-1}
              onClick={() => actions.onCreateAt({ dateISO: dayISO, allDay: true })}
              className="rounded-md bg-[var(--glass-subtle-bg)] hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              style={{ gridColumn: col + 2, gridRow: `1 / span ${allDayRows}` }}
            />
          ))}
          {allDay.bars.map((bar) => {
            const item = byId.get(bar.id)!;
            return (
              <CalendarItemPopover key={bar.id} item={item} actions={actions} tooltip={formatItemLabel(item)}>
                <button
                  type="button"
                  aria-label={formatItemLabel(item)}
                  data-calendar-item={item.id}
                  className={cn(
                    "relative z-10 mx-0.5 flex min-w-0 items-center gap-1 rounded-md px-1.5 text-left text-xs text-text-primary",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    bar.continuesBefore && "ml-0 rounded-l-none",
                    bar.continuesAfter && "mr-0 rounded-r-none",
                    item.taskDone && "line-through decoration-text-muted",
                  )}
                  style={{ gridColumn: `${bar.startCol + 2} / span ${bar.span}`, gridRow: bar.row + 1, ...tintStyle(item.color) }}
                >
                  <ItemKindIcon item={item} />
                  <span className="truncate">{item.title}</span>
                </button>
              </CalendarItemPopover>
            );
          })}
          {allDay.hiddenByDay.map((hidden, col) =>
            hidden > 0 ? (
              <button
                key={`more-${col}`}
                type="button"
                onClick={() => actions.onShowDay(days[col])}
                className="relative z-10 mx-0.5 rounded-md px-1.5 text-left text-xs font-medium text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                style={{ gridColumn: col + 2, gridRow: ALL_DAY_ROWS }}
              >
                +{hidden} ďalšie
              </button>
            ) : null,
          )}
        </div>

      </div>

      {earliestHour > 0 && (
        <button
          type="button"
          aria-expanded={showNight}
          aria-label={showNight ? "Skryť noc" : `Zobraziť noc 0:00–${earliestHour}:00`}
          onClick={() => setShowNight((open) => !open)}
          className="mb-1 ml-1 flex w-fit items-center gap-1.5 rounded-glass-sm px-1.5 py-1 text-xs text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          {showNight ? <ChevronUp className="size-3.5" aria-hidden /> : <Moon className="size-3.5" aria-hidden />}
          {showNight ? "Skryť noc" : `0:00–${earliestHour}:00`}
        </button>
      )}

      {/* Hours — the page scrolls them; no inner scroller. */}
      <div className="rounded-glass-sm">
        <div className="grid" style={{ gridTemplateColumns: columns, height: hours.length * HOUR_HEIGHT }}>
          <div className="relative">
            {hours.slice(1).map((hour) => (
              <span
                key={hour}
                className="absolute right-2 -translate-y-1/2 text-[0.6875rem] tabular-nums text-text-muted"
                style={{ top: (hour - startHour) * HOUR_HEIGHT }}
              >
                {formatClock(hour * 60)}
              </span>
            ))}
          </div>

          {days.map((dayISO, dayIndex) => {
            const segments = segmentsByDay[dayIndex];
            return (
              <div
                key={dayISO}
                className="relative cursor-cell"
                style={{
                  // Hour lines and the column edge are drawn grid content, not a surface border.
                  backgroundImage: `repeating-linear-gradient(to bottom, rgb(255 255 255 / 0.05) 0 1px, transparent 1px ${HOUR_HEIGHT}px), linear-gradient(to right, rgb(255 255 255 / 0.04) 0 1px, transparent 1px)`,
                }}
                onClick={(event) => slotFromClick(event, dayISO)}
                role="presentation"
              >
                {segments.map((segment) => {
                  const item = byId.get(segment.id)!;
                  const height = Math.max(((segment.endMinutes - segment.startMinutes) / 60) * HOUR_HEIGHT, 20);
                  // Two lines (title + time) need ~44px; shorter blocks go single-line.
                  const compact = height < 44;
                  const label = formatItemLabel(item);
                  return (
                    <CalendarItemPopover key={`${segment.id}-${segment.dayISO}`} item={item} actions={actions} tooltip={label}>
                      <button
                        type="button"
                        aria-label={label}
                        data-calendar-item={item.id}
                        className={cn(
                          "absolute flex overflow-hidden rounded-md px-1.5 text-left text-xs text-text-primary",
                          "focus-visible:z-[22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                          compact ? "flex-row items-center gap-1.5" : "flex-col py-1",
                          segment.continuesBefore && "rounded-t-none",
                          segment.continuesAfter && "rounded-b-none",
                          item.taskDone && "line-through decoration-text-muted",
                        )}
                        style={{
                          top: ((segment.startMinutes - startMinutes) / 60) * HOUR_HEIGHT + 1,
                          height: height - 2,
                          left: `calc(${segment.left * 100}% + 2px)`,
                          width: `calc(${segment.width * 100}% - 4px)`,
                          zIndex: segment.z + 1,
                          // A stacked block hides the one under it and is separated
                          // from it by a dark gap (not a light edge — Flat Glass).
                          ...(segment.overlapsBelow ? { outline: "1.5px solid rgb(10 10 16 / 0.9)" } : {}),
                          ...tintStyle(item.color, 34, segment.overlapsBelow),
                        }}
                      >
                        <span className="flex min-w-0 items-center gap-1 font-medium">
                          <ItemKindIcon item={item} />
                          <span className="truncate">{item.title}</span>
                        </span>
                        {/* A split column can't fit title + time on one line — the title wins (time is in the label). */}
                        {!(compact && segment.width < 1) && (
                          <span className="shrink-0 truncate tabular-nums text-text-secondary">
                            {compact ? formatClock(segment.startMinutes) : formatTimeRange(item)}
                          </span>
                        )}
                        {!compact && height >= 64 && item.location && (
                          <span className="truncate text-text-secondary">{item.location}</span>
                        )}
                      </button>
                    </CalendarItemPopover>
                  );
                })}

                {now && now.dateISO === dayISO && now.minutes >= startMinutes && (
                  <div
                    className="pointer-events-none absolute inset-x-0 h-0.5 bg-accent"
                    style={{ top: ((now.minutes - startMinutes) / 60) * HOUR_HEIGHT, zIndex: 21 }}
                    aria-hidden
                  >
                    <span className="absolute -left-1 -top-[3px] size-2 rounded-full bg-accent" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
