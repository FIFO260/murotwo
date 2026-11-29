"use client";

import { getISODay } from "date-fns";
import { useLayoutEffect, useRef } from "react";

import { GlassTooltip } from "@/components/glass";
import { parseIsoDateLocal } from "@/lib/dates";
import { formatIsoDate } from "@/lib/format";
import { formatHabitCount } from "@/lib/habits/format";
import type { HeatmapDay } from "@/lib/habits/calc/heatmap";
import { cn } from "@/lib/utils";

// Slovak abbreviations are lowercase ("jan", "máj") — not the English-
// style capitalised forms the first version had.
const MONTH_LABELS_SK = ["jan", "feb", "mar", "apr", "máj", "jún", "júl", "aug", "sep", "okt", "nov", "dec"];

// Sparse, GitHub-style: only every other row gets a label, to avoid
// crowding a column that's already only ~10px wide.
const WEEKDAY_ROW_LABELS_SK = ["Po", "", "St", "", "Pi", "", ""];

type Column = (HeatmapDay | null)[];

/** Pads the front with nulls so every column starts on Monday, matching the project's Monday-start week convention. */
function toMondayAlignedColumns(days: HeatmapDay[]): Column[] {
  if (days.length === 0) return [];
  const leadingGap = getISODay(parseIsoDateLocal(days[0].date)) - 1; // 0 if already Monday
  const padded: (HeatmapDay | null)[] = [...Array<null>(leadingGap).fill(null), ...days];

  const columns: Column[] = [];
  for (let i = 0; i < padded.length; i += 7) columns.push(padded.slice(i, i + 7));
  return columns;
}

function monthLabelForColumn(column: Column, previousColumn: Column | undefined): string | null {
  const firstDay = column.find((day) => day !== null);
  if (!firstDay) return null;
  const month = parseIsoDateLocal(firstDay.date).getMonth();

  const previousFirstDay = previousColumn?.find((day) => day !== null);
  const previousMonth = previousFirstDay ? parseIsoDateLocal(previousFirstDay.date).getMonth() : null;

  return month !== previousMonth ? MONTH_LABELS_SK[month] : null;
}

function tooltipCount(count: number, target: number, unit: string | null): string {
  if (target === 1 && unit === null) return count >= 1 ? "splnené" : "nesplnené";
  return formatHabitCount(count, target, unit);
}

/** Snaps count/target to a small set of visually distinct opacity steps rather than a continuous gradient. */
function intensityFor(day: HeatmapDay, target: number): number {
  if (day.count <= 0) return 0;
  const ratio = day.count / target;
  if (ratio >= 1) return 1;
  if (ratio >= 0.75) return 0.8;
  if (ratio >= 0.5) return 0.55;
  return 0.3;
}

function Cell({ day, target, unit }: { day: HeatmapDay | null; target: number; unit: string | null }) {
  // Before the habit's real start (habitStartDateISO): an invisible spacer
  // that keeps the grid's shape. The earlier outline drew months of empty
  // boxes on a new habit, which read as a year of misses (F4 critique),
  // and was a border on a glass surface besides.
  if (day === null || day.beforeStart) return <div className="size-[10px]" />;

  // Not a scheduled day for this habit (specific_weekdays only) — a faint
  // neutral dot, never styled as a miss (nothing was required of it).
  if (!day.scheduled) {
    return <div className="size-[10px] rounded-[2px] bg-white/[0.04]" />;
  }

  const intensity = intensityFor(day, target);
  return (
    <GlassTooltip content={`${formatIsoDate(day.date)} — ${tooltipCount(day.count, target, unit)}`}>
      <div
        className="size-[10px] rounded-[2px] bg-white/10"
        style={intensity > 0 ? { backgroundColor: "var(--positive)", opacity: intensity } : undefined}
      />
    </GlassTooltip>
  );
}

function HeatmapGrid({ days, target, unit }: { days: HeatmapDay[]; target: number; unit: string | null }) {
  const columns = toMondayAlignedColumns(days);

  return (
    <div className="flex gap-[3px]">
      {/* Sticky so the row labels stay put while the grid scrolls (it opens scrolled to today, i.e. right). */}
      <div className="sticky left-0 z-10 flex flex-col gap-[3px] bg-[var(--glass-solid-bg)] pr-1 pt-[18px] text-[11px] leading-none text-text-muted">
        {WEEKDAY_ROW_LABELS_SK.map((label, index) => (
          <span key={index} className="flex h-[10px] items-center">
            {label}
          </span>
        ))}
      </div>
      <div className="flex gap-[3px]">
        {columns.map((column, index) => {
          const monthLabel = monthLabelForColumn(column, columns[index - 1]);
          return (
            <div key={index} className="flex flex-col gap-[3px]">
              <span className="block h-[14px] whitespace-nowrap text-[11px] leading-none text-text-muted">{monthLabel}</span>
              {column.map((day, rowIndex) => (
                <Cell key={day?.date ?? `empty-${rowIndex}`} day={day} target={target} unit={unit} />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * GitHub-style yearly heatmap. Full year (53 weeks) only when its own
 * container is wide enough (`@3xl`, ~768px) — a container query, not a
 * viewport breakpoint: the detail sheet is ~400px wide even on a desktop
 * window, and the old `md:` switch put a full year into it, scrolled to
 * its oldest (empty) months (F4 critique P1). Narrower containers get the
 * last ~26 weeks. Either way the scroller starts at its right edge, so
 * today is what's visible first. Rendered twice (not JS-measured) so
 * there's no server/client width-detection mismatch.
 */
export function HabitYearHeatmap({
  days,
  target,
  unit = null,
  className,
}: {
  days: HeatmapDay[];
  target: number;
  unit?: string | null;
  className?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const recentDays = days.slice(Math.max(0, days.length - 26 * 7));

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) scroller.scrollLeft = scroller.scrollWidth;
  }, [days.length]);

  return (
    <div className={cn("@container", className)}>
      <div ref={scrollerRef} className="overflow-x-auto pb-1" tabIndex={0} aria-label="História návyku za posledný rok">
        <div className="inline-block @3xl:hidden">
          <HeatmapGrid days={recentDays} target={target} unit={unit} />
        </div>
        <div className="hidden @3xl:inline-block">
          <HeatmapGrid days={days} target={target} unit={unit} />
        </div>
      </div>
    </div>
  );
}
