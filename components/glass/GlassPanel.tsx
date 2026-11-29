import type { ComponentPropsWithoutRef } from "react";

import { glassSurface, type GlassLevel } from "@/lib/glass";
import { cn } from "@/lib/utils";

type GlassPanelProps = ComponentPropsWithoutRef<"div"> & {
  level?: GlassLevel;
};

/** The base glass surface. Other glass components build on this. */
export function GlassPanel({ level = "glass", className, children, ...props }: GlassPanelProps) {
  return (
    <div className={glassSurface(level, cn("p-4", className))} {...props}>
      {children}
    </div>
  );
}
