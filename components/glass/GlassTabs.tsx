"use client";

import { Tabs } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/utils";

export const GlassTabs = Tabs.Root;
export const GlassTabsContent = Tabs.Content;

export function GlassTabsList({ className, ...props }: ComponentPropsWithoutRef<typeof Tabs.List>) {
  return (
    <Tabs.List
      className={cn(
        "inline-flex items-center gap-1 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1",
        className,
      )}
      {...props}
    />
  );
}

export function GlassTabsTrigger({ className, ...props }: ComponentPropsWithoutRef<typeof Tabs.Trigger>) {
  return (
    <Tabs.Trigger
      className={cn(
        // Instant (untransitioned) state swap — no transition-colors, per
        // DESIGN.md's "animate only transform/opacity" rule.
        "rounded-glass-sm px-3 py-1.5 text-sm font-medium text-text-secondary",
        // A solid --accent fill here read as a second CTA next to an actual
        // primary button beside it (e.g. "+ Nová úloha") — both competing
        // for the same accent weight. Quieter active state: accent-colored
        // label + an inset underline (not a real border, so it doesn't
        // shift layout between states) reads as "selected" without matching
        // a button's visual weight. The underline is a selection indicator,
        // not a card edge — not covered by the Flat Glass Rule. The label
        // itself is white, not accent: #7c5cff text measured 4.25:1 over the
        // bright video frames (A17 audit) — the underline carries the accent.
        "data-[state=active]:bg-[var(--glass-strong-bg)] data-[state=active]:text-text-primary",
        "data-[state=active]:shadow-[inset_0_-2px_0_0_var(--accent)]",
        "hover:text-text-primary",
        className,
      )}
      {...props}
    />
  );
}
