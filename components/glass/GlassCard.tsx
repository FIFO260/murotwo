import type { ComponentPropsWithoutRef } from "react";

import { glassSurface } from "@/lib/glass";
import { cn } from "@/lib/utils";

type GlassCardProps = ComponentPropsWithoutRef<"div">;

/**
 * The standard bento-grid widget container — glass level, padded. No
 * box-shadow: DESIGN.md's Elevation & Depth rule is explicit that depth
 * comes from transparency/blur/light (the Light Edge Rule in glassSurface),
 * never classic box-shadow layers — a shadow here would also outrank the
 * "strong" level's depth, which is supposed to read as closer to the user.
 */
export function GlassCard({ className, children, ...props }: GlassCardProps) {
  return (
    <div className={glassSurface("glass", cn("h-full p-5", className))} {...props}>
      {children}
    </div>
  );
}
