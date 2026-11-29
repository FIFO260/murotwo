import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { CalendarSourcesContent } from "@/components/calendar/sources/CalendarSourcesContent";
import { SectionHeader, Skeleton } from "@/components/glass";
import { getCalendarSettings } from "@/lib/calendar/queries";
import { getCalendarSources } from "@/lib/calendar/sources/queries";

async function SourcesSection() {
  const [{ tags, layers }, sources] = await Promise.all([getCalendarSettings(), getCalendarSources()]);
  // After the queries: createClient() has already called connection() (Cache Components rule).
  const nowISO = new Date().toISOString();
  return <CalendarSourcesContent tags={tags} initialLayers={layers} sources={sources} nowISO={nowISO} />;
}

/** Same grid as the loaded page (two settings cards, then the full-width sources card), so nothing jumps. */
function SourcesSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-80 w-full lg:col-span-2" />
    </div>
  );
}

export default function CalendarSourcesPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href="/kalendar"
          className="flex w-fit items-center gap-1.5 rounded-glass-sm text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Kalendár
        </Link>
        <SectionHeader title="Zdroje kalendára" description="Čo sa zobrazuje v kalendári a odkiaľ to pochádza." />
      </div>
      <Suspense fallback={<SourcesSkeleton />}>
        <SourcesSection />
      </Suspense>
    </div>
  );
}
