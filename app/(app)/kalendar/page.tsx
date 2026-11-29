import { cookies, headers } from "next/headers";
import { connection, userAgent } from "next/server";
import { Suspense } from "react";

import { CalendarAutoSync } from "@/components/calendar/CalendarAutoSync";
import { CalendarPageContent } from "@/components/calendar/CalendarPageContent";
import { SectionHeader, Skeleton } from "@/components/glass";
import { dataWindow } from "@/lib/calendar/calc/view-range";
import { getCheckups } from "@/lib/calendar/checkups/queries";
import { getCalendarData } from "@/lib/calendar/queries";
import { CALENDAR_VIEW_COOKIE, isCalendarView, parseCalendarParams } from "@/lib/calendar/view";
import { todayInTimeZone, toLocalISODate } from "@/lib/dates";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function CalendarSection({ searchParams }: { searchParams: SearchParams }) {
  // "today" + cookies() are dynamic — connection() first (Cache Components rule).
  await connection();
  const todayISO = toLocalISODate(todayInTimeZone());
  const [params, cookieStore, requestHeaders] = await Promise.all([searchParams, cookies(), headers()]);
  // A phone shows only the agenda (F7 block A). The client knows from the viewport, but only after hydration —
  // the User-Agent lets the server render the agenda from the first byte, with no flash of the week grid.
  const phoneHint = userAgent({ headers: requestHeaders }).device.type === "mobile";
  const viewCookie = cookieStore.get(CALENDAR_VIEW_COOKIE)?.value;
  const defaultView = isCalendarView(viewCookie) ? viewCookie : "tyzden";

  const { anchorISO } = parseCalendarParams(
    { pohlad: firstValue(params.pohlad), datum: firstValue(params.datum) },
    { view: defaultView, todayISO },
  );
  const [data, checkups] = await Promise.all([getCalendarData(dataWindow(anchorISO)), getCheckups()]);

  return (
    <CalendarPageContent
      todayISO={todayISO}
      defaultView={defaultView}
      phoneHint={phoneHint}
      data={data}
      checkups={checkups}
    />
  );
}

export default function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col gap-6">
      <CalendarAutoSync />
      <SectionHeader
        title="Kalendár"
        description="Vlastné udalosti, rozvrh, úlohy s termínom a pripojené kalendáre."
        hideDescriptionOnPhone
      />
      <Suspense fallback={<Skeleton className="h-[36rem] w-full" />}>
        <CalendarSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
