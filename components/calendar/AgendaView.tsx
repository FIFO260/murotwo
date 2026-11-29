"use client";

import { CalendarPlus } from "lucide-react";

import { CalendarItemPopover } from "@/components/calendar/CalendarItemPopover";
import { CheckupIcon, TaskIcon } from "@/components/calendar/TaskIcon";
import { dotStyle } from "@/components/calendar/itemStyle";
import type { CalendarActions } from "@/components/calendar/types";
import { EmptyState, GlassButton } from "@/components/glass";
import type { CalendarItem } from "@/lib/calendar/calc/items";
import { coveredDays } from "@/lib/calendar/calc/segments";
import { daysInRange, type DayRange } from "@/lib/calendar/calc/view-range";
import { formatItemLabel, formatLongDay, formatTimeRange } from "@/lib/calendar/format";
import { addDaysISO } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function AgendaView({
  range,
  todayISO,
  items,
  actions,
}: {
  range: DayRange;
  todayISO: string;
  items: CalendarItem[];
  actions: CalendarActions;
}) {
  // Multi-day items appear under every day they cover, like a printed planner.
  const groups = daysInRange(range)
    .map((dayISO) => ({
      dayISO,
      items: items.filter((item) => {
        const [first, last] = coveredDays(item);
        return first <= dayISO && dayISO <= last;
      }),
    }))
    .filter((group) => group.items.length > 0);

  if (groups.length === 0) {
    return (
      <EmptyState
        icon={CalendarPlus}
        title="Nasledujúcich 30 dní je voľných"
        description="Pridaj udalosť alebo zapni ďalšie vrstvy."
        action={
          <GlassButton onClick={() => actions.onCreateAt({ dateISO: range.startISO })}>Nová udalosť</GlassButton>
        }
      />
    );
  }

  return (
    <ol className="flex flex-col gap-5">
      {groups.map((group) => {
        const isToday = group.dayISO === todayISO;
        const label =
          group.dayISO === todayISO ? "Dnes" : group.dayISO === addDaysISO(todayISO, 1) ? "Zajtra" : null;
        return (
          <li key={group.dayISO} className="flex flex-col gap-1.5">
            <h3 className="flex items-baseline gap-2 text-sm">
              {/* Today: white + accent underline, not accent text (3.1:1 on bright frames — A17 audit). */}
              <span
                className={cn(
                  "font-medium text-text-primary",
                  isToday && "underline decoration-accent decoration-2 underline-offset-4",
                )}
              >
                {formatLongDay(group.dayISO)}
              </span>
              {label && <span className="text-text-muted">{label}</span>}
            </h3>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const [first, last] = coveredDays(item);
                const continues = first < group.dayISO || last > group.dayISO;
                return (
                  <li key={item.id}>
                    <CalendarItemPopover item={item} actions={actions}>
                      <button
                        type="button"
                        aria-label={formatItemLabel(item)}
                        data-calendar-item={item.id}
                        className="grid w-full grid-cols-[6.5rem_0.75rem_1fr] items-center gap-x-3 rounded-glass-sm px-2.5 py-2 text-left text-sm hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:grid-cols-[7.5rem_0.75rem_1fr_auto]"
                      >
                        <span className="tabular-nums text-text-secondary">
                          {item.allDay || continues ? (item.allDay ? "celý deň" : "pokračuje") : formatTimeRange(item)}
                        </span>
                        {item.kind === "task" ? (
                          <TaskIcon done={item.taskDone} />
                        ) : (
                          <span className="size-2 rounded-full" style={dotStyle(item.color)} aria-hidden />
                        )}
                        <span className="min-w-0">
                          <span className="flex min-w-0 items-center gap-1.5">
                            {item.checkupId && <CheckupIcon />}
                            <span
                              className={cn(
                                "block truncate text-text-primary",
                                item.taskDone && "line-through decoration-text-muted",
                              )}
                            >
                              {item.title}
                            </span>
                          </span>
                          {item.location && <span className="block truncate text-xs text-text-muted">{item.location}</span>}
                        </span>
                        <span className="hidden truncate text-xs text-text-muted sm:block">{item.sourceLabel}</span>
                      </button>
                    </CalendarItemPopover>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
