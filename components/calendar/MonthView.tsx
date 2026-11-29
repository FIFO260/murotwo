"use client";

import { useState, type KeyboardEvent } from "react";

import { CalendarItemPopover } from "@/components/calendar/CalendarItemPopover";
import { ItemKindIcon } from "@/components/calendar/TaskIcon";
import { dotStyle, tintStyle } from "@/components/calendar/itemStyle";
import type { CalendarActions } from "@/components/calendar/types";
import type { CalendarItem } from "@/lib/calendar/calc/items";
import { layoutMonthWeek } from "@/lib/calendar/calc/layout";
import { coveredDays } from "@/lib/calendar/calc/segments";
import { daysInRange, type DayRange } from "@/lib/calendar/calc/view-range";
import { addDaysISO } from "@/lib/dates";
import { useIsPhone } from "@/lib/hooks/useIsPhone";
import { WEEKDAY_HEADERS, formatClock, formatItemLabel, formatLongDay } from "@/lib/calendar/format";
import { instantToWall } from "@/lib/calendar/time";
import { cn } from "@/lib/utils";

/** Up to 4 bars per day; an overflowing day shows 3 + "+N ďalšie" (busy-school-day density, shape A7). */
const MAX_ROWS = 4;
/** 24px on phones — the 22px all-day bars failed WCAG 2.5.8 next to the day cell (A17 audit). */
const ROW_HEIGHT = "var(--month-row)";

/** Slovak plural: 1 položka, 2–4 položky, 5+ položiek. */
function itemCountLabel(count: number): string {
  return `${count} ${count === 1 ? "položka" : count < 5 ? "položky" : "položiek"}`;
}

/** Arrow keys move between day cells (one tab stop for the whole grid — plan §9, A17). */
const KEY_STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function itemsCoveringDay(items: CalendarItem[], dayISO: string): number {
  return items.filter((item) => {
    const [first, last] = coveredDays(item);
    return first <= dayISO && dayISO <= last;
  }).length;
}

export function MonthView({
  range,
  anchorISO,
  todayISO,
  items,
  actions,
}: {
  range: DayRange;
  anchorISO: string;
  todayISO: string;
  items: CalendarItem[];
  actions: CalendarActions;
}) {
  const days = daysInRange(range);
  const weeks = Array.from({ length: days.length / 7 }, (_, index) => days.slice(index * 7, index * 7 + 7));
  const anchorMonth = anchorISO.slice(0, 7);
  const byId = new Map(items.map((item) => [item.id, item]));
  // Phones: a 55px cell can't show a title, so timed items become dots and a
  // tap opens the day (A17); multi-day/all-day bars still read as bars.
  const isPhone = useIsPhone();
  const timedOn = (dayISO: string) =>
    items.filter((item) => !item.allDay && coveredDays(item)[0] === dayISO && coveredDays(item)[1] === dayISO);
  // Roving tab stop: today when visible, else the 1st of the shown month.
  const fallbackISO = days.includes(todayISO) ? todayISO : `${anchorMonth}-01`;
  const [focusISO, setFocusISO] = useState(fallbackISO);
  const tabStopISO = days.includes(focusISO) ? focusISO : fallbackISO;

  function onGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    const fromISO = target.dataset.day;
    if (!fromISO) return;
    let nextISO: string | null = null;
    if (event.key in KEY_STEP) nextISO = addDaysISO(fromISO, KEY_STEP[event.key]);
    const col = days.indexOf(fromISO) % 7;
    if (event.key === "Home") nextISO = addDaysISO(fromISO, -col);
    if (event.key === "End") nextISO = addDaysISO(fromISO, 6 - col);
    if (!nextISO || !days.includes(nextISO)) return;
    event.preventDefault();
    setFocusISO(nextISO);
    event.currentTarget.querySelector<HTMLElement>(`[data-day="${nextISO}"]`)?.focus();
  }

  return (
    <div className="flex flex-col">
      <div className="grid grid-cols-7 pb-1.5" aria-hidden>
        {WEEKDAY_HEADERS.map((label) => (
          <div key={label} className="px-2.5 text-right text-xs font-medium text-text-muted max-sm:px-0 max-sm:text-center">
            {label}
          </div>
        ))}
      </div>

      {/* Grid lines are the 1px gaps showing this wash through — drawn grid content like the time grid's hour
          lines, not a surface border. Cells alone (glass-subtle on glass) vanished in midnight (A17). */}
      <div className="flex flex-col gap-px overflow-hidden rounded-glass-sm bg-white/[0.08]" onKeyDown={onGridKeyDown}>
        {weeks.map((week) => {
          const layout = layoutMonthWeek(items, week[0], MAX_ROWS);
          return (
            <div
              key={week[0]}
              // Phones: a taller date row holds the date chip plus its line of dots.
              className="grid grid-cols-7 gap-px [--month-head:2rem] [--month-row:1.5rem] sm:[--month-head:1.75rem] sm:[--month-row:1.375rem]"
              style={{ gridTemplateRows: `var(--month-head) repeat(${MAX_ROWS}, ${ROW_HEIGHT}) 0.375rem` }}
            >
              {week.map((dayISO, col) => {
                const isToday = dayISO === todayISO;
                const inMonth = dayISO.slice(0, 7) === anchorMonth;
                const count = itemsCoveringDay(items, dayISO);
                return (
                  <button
                    key={dayISO}
                    type="button"
                    data-day={dayISO}
                    tabIndex={dayISO === tabStopISO ? 0 : -1}
                    onFocus={() => setFocusISO(dayISO)}
                    onClick={() => (isPhone ? actions.onShowDay(dayISO) : actions.onCreateAt({ dateISO: dayISO }))}
                    aria-label={`${formatLongDay(dayISO)} — ${count === 0 ? "bez udalostí" : itemCountLabel(count)}, ${isPhone ? "otvoriť deň" : "pridať udalosť"}`}
                    className={cn(
                      "relative flex items-start justify-end p-1 text-left max-sm:justify-center",
                      "focus-visible:relative focus-visible:z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      // Days outside the month sit darker, so the month reads as one block in every theme.
                      inMonth ? "bg-[rgb(10_10_16/0.5)] hover:bg-[rgb(30_30_40/0.5)]" : "bg-[rgb(10_10_16/0.78)]",
                    )}
                    style={{ gridColumn: col + 1, gridRow: "1 / -1" }}
                  >
                    <span
                      className={cn(
                        "flex size-6 items-center justify-center rounded-full text-xs tabular-nums max-sm:size-5",
                        isToday && "bg-accent font-semibold text-accent-foreground",
                        !isToday && (inMonth ? "text-text-secondary" : "text-text-muted"),
                      )}
                    >
                      {Number(dayISO.slice(8))}
                    </span>
                    {isPhone && (
                      <span className="absolute inset-x-0 top-[1.5625rem] flex justify-center gap-0.5" aria-hidden>
                        {timedOn(dayISO)
                          .slice(0, 4)
                          .map((item) => (
                            <span key={item.id} className="size-1.5 rounded-full" style={dotStyle(item.color)} />
                          ))}
                      </span>
                    )}
                  </button>
                );
              })}

              {layout.bars.map((bar) => {
                const item = byId.get(bar.id)!;
                const isBlock = item.allDay || bar.span > 1;
                if (isPhone && !isBlock) return null;
                return (
                  <CalendarItemPopover key={bar.id} item={item} actions={actions} tooltip={formatItemLabel(item)}>
                    <button
                      type="button"
                      aria-label={formatItemLabel(item)}
                      data-calendar-item={item.id}
                      className={cn(
                        "relative z-10 mx-0.5 flex min-w-0 items-center gap-1.5 px-1.5 text-left text-xs",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                        isBlock ? "rounded-md text-text-primary" : "rounded-md text-text-secondary hover:bg-white/[0.06]",
                        bar.continuesBefore && "rounded-l-none ml-0",
                        bar.continuesAfter && "rounded-r-none mr-0",
                        item.taskDone && "line-through decoration-text-muted",
                      )}
                      style={{
                        gridColumn: `${bar.startCol + 1} / span ${bar.span}`,
                        gridRow: bar.row + 2,
                        ...(isBlock ? tintStyle(item.color) : {}),
                      }}
                    >
                      {!isBlock && <span className="size-1.5 shrink-0 rounded-full" style={dotStyle(item.color)} aria-hidden />}
                      {!item.allDay && (
                        // A 55px phone cell fit the time and nothing else (A17) — the title wins there.
                        <span className="shrink-0 tabular-nums text-text-muted max-sm:hidden">
                          {formatClock(instantToWall(item.startAt!).minutes)}
                        </span>
                      )}
                      <ItemKindIcon item={item} />
                      <span className="truncate">{item.title}</span>
                    </button>
                  </CalendarItemPopover>
                );
              })}

              {layout.hiddenByDay.map((hidden, col) =>
                hidden > 0 && !isPhone ? (
                  <button
                    key={`more-${col}`}
                    type="button"
                    onClick={() => actions.onShowDay(week[col])}
                    className="relative z-10 mx-0.5 rounded-md px-1.5 text-left text-xs font-medium text-text-secondary hover:bg-white/[0.06] hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    style={{ gridColumn: col + 1, gridRow: MAX_ROWS + 1 }}
                  >
                    +{hidden} ďalšie
                  </button>
                ) : null,
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
