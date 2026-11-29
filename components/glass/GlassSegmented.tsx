"use client";

import { ToggleGroup } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/utils";

/**
 * A segmented control: one choice out of a few, styled exactly like GlassTabs but without tab semantics — for a
 * switch that changes what one region shows (calendar view, a habit's 7/30/90-day range) rather than flipping
 * between tab panels. GlassTabs there announced tabs that controlled nothing (F7 block A audit).
 */
export function GlassSegmented({
  value,
  onValueChange,
  className,
  ...props
}: Omit<ComponentPropsWithoutRef<typeof ToggleGroup.Root>, "type" | "value" | "onValueChange" | "defaultValue"> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // A single toggle group lets the active item be clicked off (""): a segmented control always has one choice.
      onValueChange={(next) => next && onValueChange(next)}
      className={cn("inline-flex items-center gap-1 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1", className)}
      {...props}
    />
  );
}

export function GlassSegmentedItem({ className, ...props }: ComponentPropsWithoutRef<typeof ToggleGroup.Item>) {
  return (
    <ToggleGroup.Item
      className={cn(
        // Same look as GlassTabsTrigger: white label, accent underline for the chosen one (see its notes).
        "rounded-glass-sm px-3 py-1.5 text-sm font-medium text-text-secondary hover:text-text-primary",
        "data-[state=on]:bg-[var(--glass-strong-bg)] data-[state=on]:text-text-primary",
        "data-[state=on]:shadow-[inset_0_-2px_0_0_var(--accent)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
        className,
      )}
      {...props}
    />
  );
}
