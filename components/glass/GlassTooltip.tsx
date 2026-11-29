"use client";

import { Tooltip } from "radix-ui";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { glassSurface } from "@/lib/glass";
import { cn } from "@/lib/utils";

/** Wrap the app (or a gallery page) once — shares hover-delay state. */
export const GlassTooltipProvider = Tooltip.Provider;

type GlassTooltipProps = {
  content: ReactNode;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<typeof Tooltip.Trigger>, "content" | "children" | "asChild">;

/**
 * Extra props go to the trigger, so the tooltip can itself sit inside
 * another `asChild` trigger (e.g. a popover's) — Radix's Slot hands the
 * outer trigger's props/ref to this component, and they reach the element.
 */
export function GlassTooltip({ content, children, ...triggerProps }: GlassTooltipProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild {...triggerProps}>
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          className={cn(glassSurface("strong", "px-3 py-1.5 text-xs text-text-primary"))}
        >
          {content}
          <Tooltip.Arrow className="fill-[var(--glass-strong-bg)]" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
