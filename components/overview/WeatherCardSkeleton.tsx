import { GlassCard, SectionHeader, Skeleton } from "@/components/glass";

/**
 * Matches WeatherCard's shape so there's no layout shift once the real data
 * streams in — this is also what makes the Suspense boundary around
 * WeatherCard worth having at all (see app/(app)/page.tsx).
 */
export function WeatherCardSkeleton() {
  return (
    <GlassCard className="flex flex-col gap-3">
      <SectionHeader level="card" title="Počasie" />
      <Skeleton className="h-6 w-40" />
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-full" />
        <Skeleton className="h-8 w-20" />
      </div>
      <Skeleton className="h-4 w-24" />
    </GlassCard>
  );
}
