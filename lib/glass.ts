import { cn } from "@/lib/utils";

export type GlassLevel = "subtle" | "glass" | "strong" | "solid";

/**
 * Shared glass-surface classes for every level. Flat, borderless glass:
 * fill + blur + saturate only — no border, no gradient edge highlight.
 * The previous version's 1px top-highlight gradient (the "Light Edge
 * Rule") read as a glossy/3D sheen ("Windows 7 Aero") rather than modern
 * flat glass; rejected after an in-browser A/B/C comparison on /dev/ui.
 * See DESIGN.md's Elevation & Depth section.
 */
export function glassSurface(level: GlassLevel, className?: string) {
  return cn(
    "rounded-glass",
    level === "subtle" && "bg-[var(--glass-subtle-bg)]",
    level === "glass" &&
      "bg-[var(--glass-bg)] backdrop-blur-[var(--glass-blur)] backdrop-saturate-[var(--glass-saturate)]",
    level === "strong" &&
      "bg-[var(--glass-strong-bg)] backdrop-blur-[var(--glass-strong-blur)] backdrop-saturate-[var(--glass-saturate)]",
    level === "solid" && "bg-[var(--glass-solid-bg)]",
    className,
  );
}
