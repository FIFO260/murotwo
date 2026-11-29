import type { ComponentPropsWithoutRef } from "react";

import { glassSurface } from "@/lib/glass";
import { cn } from "@/lib/utils";

type SkeletonProps = ComponentPropsWithoutRef<"div">;

/**
 * Glass shimmer placeholder. Pulses opacity only — respects
 * prefers-reduced-motion. Uses the "strong" level, not "subtle": subtle's
 * low alpha reads fine over the video's bright frames but is nearly
 * invisible against the darker midnight/amber/ember backgrounds — a loading
 * indicator that disappears into its own backdrop fails its one job
 * (critique finding, verified live against Amber).
 */
export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div data-skeleton className={glassSurface("strong", cn("motion-safe:animate-pulse", className))} {...props} />
  );
}
