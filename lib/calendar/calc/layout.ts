import { addDaysISO, daysBetweenISO } from "@/lib/dates";
import { coveredDays, type DaySegment, type TimedSpan } from "@/lib/calendar/calc/segments";
import { instantToWall } from "@/lib/calendar/time";

export type PositionedSegment = DaySegment & {
  /** Horizontal position as fractions of the day column (0–1). */
  left: number;
  width: number;
  /** Paint order — later-starting items are drawn over earlier ones. */
  z: number;
  /** Drawn on top of a still-running earlier item — needs an opaque fill and a separating gap. */
  overlapsBelow: boolean;
};

/** "stack" for a wide single-day column, "columns" where columns are narrow (week view, phones). */
export type TimedLayoutMode = "stack" | "columns";

/** Starts closer than this collide visually (their titles would overlap) and share columns instead of stacking. */
export const TITLE_COLLISION_MINUTES = 30;
/** Indent of a stacked item relative to the item it's drawn over. */
export const STACK_INDENT = 0.14;
/** A stacked item never gets narrower than this, however deep the stack. */
const MAX_LEFT = 0.5;

/**
 * Google-Calendar-style layout for one day column of the time grid.
 *
 * Items are grouped by start: those starting within
 * TITLE_COLLISION_MINUTES of a group's first item would have colliding
 * titles, so they split the group's band into equal columns. A group that
 * starts later than that, while earlier items are still running, is
 * *stacked*: indented a little past the rightmost running item and stretched
 * to the right edge, drawn over it — the earlier item's title, at its top,
 * stays readable, and the later (often short) item keeps most of the width
 * instead of being squeezed into a half-column. Very short items are laid
 * out at the height they're drawn at (`minMinutes`). Touching
 * (end == next start) is not an overlap.
 */
export function layoutTimedDay(
  segments: DaySegment[],
  minMinutes = 20,
  mode: TimedLayoutMode = "stack",
): PositionedSegment[] {
  const sorted = [...segments].sort(
    (a, b) => a.startMinutes - b.startMinutes || b.endMinutes - a.endMinutes || a.id.localeCompare(b.id),
  );
  const visualEnd = (segment: DaySegment) => Math.max(segment.endMinutes, segment.startMinutes + minMinutes);
  if (mode === "columns") return layoutColumns(sorted, visualEnd);

  const placed: PositionedSegment[] = [];
  let index = 0;
  while (index < sorted.length) {
    const groupStart = sorted[index].startMinutes;
    const group: DaySegment[] = [];
    while (index < sorted.length && sorted[index].startMinutes - groupStart < TITLE_COLLISION_MINUTES) {
      group.push(sorted[index]);
      index++;
    }

    const running = placed.filter((item) => visualEnd(item) > groupStart);
    const base =
      running.length === 0 ? 0 : Math.min(MAX_LEFT, Math.max(...running.map((item) => item.left)) + STACK_INDENT);
    const columnWidth = (1 - base) / group.length;

    group.forEach((segment, column) => {
      placed.push({
        ...segment,
        left: base + column * columnWidth,
        width: columnWidth,
        z: placed.length,
        overlapsBelow: running.length > 0,
      });
    });
  }
  return placed;
}

/**
 * Side-by-side layout for narrow day columns (week view, phones), where a
 * stacked block would bury the one under it — its time and place included
 * (A17 critique). Each cluster of visually overlapping items splits the
 * column into as many columns as it needs at once; an item then widens to
 * the right over columns that stay free for its whole span.
 */
function layoutColumns(sorted: DaySegment[], visualEnd: (segment: DaySegment) => number): PositionedSegment[] {
  const placed: PositionedSegment[] = [];
  let index = 0;
  while (index < sorted.length) {
    const cluster: { segment: DaySegment; column: number }[] = [];
    const columnEnds: number[] = [];
    let clusterEnd = -1;
    while (index < sorted.length && (cluster.length === 0 || sorted[index].startMinutes < clusterEnd)) {
      const segment = sorted[index];
      let column = columnEnds.findIndex((end) => end <= segment.startMinutes);
      if (column === -1) column = columnEnds.length;
      columnEnds[column] = visualEnd(segment);
      clusterEnd = Math.max(clusterEnd, visualEnd(segment));
      cluster.push({ segment, column });
      index++;
    }

    const count = columnEnds.length;
    const overlaps = (a: DaySegment, b: DaySegment) =>
      a.startMinutes < visualEnd(b) && b.startMinutes < visualEnd(a);
    for (const { segment, column } of cluster) {
      let span = 1;
      while (
        column + span < count &&
        !cluster.some((other) => other.column === column + span && overlaps(segment, other.segment))
      ) {
        span++;
      }
      placed.push({
        ...segment,
        left: column / count,
        width: span / count,
        z: placed.length,
        overlapsBelow: false,
      });
    }
  }
  return placed;
}

export type MonthBar = {
  id: string;
  row: number;
  /** 0 = Monday. */
  startCol: number;
  span: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
};

export type MonthWeekLayout = {
  bars: MonthBar[];
  /** Per day column, how many items didn't fit — rendered as "+N ďalšie". */
  hiddenByDay: number[];
};

function sortKeyMinutes(item: TimedSpan): number {
  return item.allDay ? -1 : instantToWall(item.startAt!).minutes;
}

/** One Monday-first week row of the month grid. */
export function layoutMonthWeek(items: TimedSpan[], weekStartISO: string, maxRows: number): MonthWeekLayout {
  return layoutDayRow(items, weekStartISO, 7, maxRows);
}

/**
 * Bars for a row of `dayCount` consecutive days — a month-grid week, or the
 * week/day view's "celý deň" row, so a multi-day item is always ONE
 * continuous bar across its days, never a bar per day. Longer (multi-day)
 * items first, then all-day before timed, then by start time and title —
 * each takes the first row free across all of its columns. Rows from
 * `maxRows` on are not drawn; when any item of a day is cut, the day's last
 * visible row is given up for the "+N ďalšie" link, so the link never
 * covers a bar.
 */
export function layoutDayRow(
  items: TimedSpan[],
  firstDayISO: string,
  dayCount: number,
  maxRows: number,
): MonthWeekLayout {
  const weekStartISO = firstDayISO;
  const lastCol = dayCount - 1;
  const weekEndISO = addDaysISO(weekStartISO, lastCol);
  const spans = items
    .map((item) => {
      const [first, last] = coveredDays(item);
      if (last < weekStartISO || first > weekEndISO) return null;
      const startCol = Math.max(0, daysBetweenISO(weekStartISO, first));
      const endCol = Math.min(lastCol, daysBetweenISO(weekStartISO, last));
      return {
        item,
        startCol,
        span: endCol - startCol + 1,
        fullSpan: daysBetweenISO(first, last) + 1,
        continuesBefore: first < weekStartISO,
        continuesAfter: last > weekEndISO,
      };
    })
    .filter((span) => span !== null)
    .sort(
      (a, b) =>
        b.fullSpan - a.fullSpan ||
        a.startCol - b.startCol ||
        sortKeyMinutes(a.item) - sortKeyMinutes(b.item) ||
        a.item.title.localeCompare(b.item.title, "sk") ||
        a.item.id.localeCompare(b.item.id),
    );

  const occupied: boolean[][] = [];
  const placed = spans.map((span) => {
    let row = 0;
    while (occupied[row]?.slice(span.startCol, span.startCol + span.span).some(Boolean)) row++;
    occupied[row] ??= Array<boolean>(dayCount).fill(false);
    for (let col = span.startCol; col < span.startCol + span.span; col++) occupied[row][col] = true;
    return { ...span, row };
  });

  const totalByDay = Array<number>(dayCount).fill(0);
  for (const span of placed) for (let col = span.startCol; col < span.startCol + span.span; col++) totalByDay[col]++;
  // A day that overflows shows maxRows-1 bars + the "+N" link in the last row.
  const rowLimitByDay = totalByDay.map((total) => (total > maxRows ? maxRows - 1 : maxRows));

  const bars: MonthBar[] = [];
  const shownByDay = Array<number>(dayCount).fill(0);
  for (const span of placed) {
    const cols = Array.from({ length: span.span }, (_, index) => span.startCol + index);
    if (cols.some((col) => span.row >= rowLimitByDay[col])) continue;
    for (const col of cols) shownByDay[col]++;
    bars.push({
      id: span.item.id,
      row: span.row,
      startCol: span.startCol,
      span: span.span,
      continuesBefore: span.continuesBefore,
      continuesAfter: span.continuesAfter,
    });
  }

  return { bars, hiddenByDay: totalByDay.map((total, col) => total - shownByDay[col]) };
}
