"use client";

import { Select } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import type { ComponentPropsWithoutRef } from "react";

import { glassSurface } from "@/lib/glass";
import { cn } from "@/lib/utils";

export const GlassSelect = Select.Root;
export const GlassSelectValue = Select.Value;
export const GlassSelectGroup = Select.Group;
export const GlassSelectLabel = Select.Label;

export function GlassSelectTrigger({ className, children, ...props }: ComponentPropsWithoutRef<typeof Select.Trigger>) {
  return (
    <Select.Trigger
      className={cn(
        // Same functional-affordance exception as GlassInput — see its comment.
        "inline-flex items-center justify-between gap-2 rounded-glass-sm border border-white/10 bg-[var(--glass-subtle-bg)] px-3 py-2 text-sm text-text-primary",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black",
        className,
      )}
      {...props}
    >
      {children}
      <Select.Icon>
        <ChevronDown className="size-4 text-text-muted" />
      </Select.Icon>
    </Select.Trigger>
  );
}

export function GlassSelectContent({
  className,
  children,
  level = "strong",
  ...props
}: ComponentPropsWithoutRef<typeof Select.Content> & {
  /** "solid" (no blur) inside a dialog — glass-strong on the dialog's glass-strong nests blur (DESIGN.md). */
  level?: "strong" | "solid";
}) {
  return (
    <Select.Portal>
      <Select.Content
        className={glassSurface(level, cn("z-50 overflow-hidden p-1 text-text-primary", className))}
        {...props}
      >
        <Select.Viewport>{children}</Select.Viewport>
      </Select.Content>
    </Select.Portal>
  );
}

export function GlassSelectItem({ className, children, ...props }: ComponentPropsWithoutRef<typeof Select.Item>) {
  return (
    <Select.Item
      className={cn(
        "relative flex cursor-pointer items-center rounded-glass-sm py-1.5 pl-7 pr-3 text-sm outline-none",
        "data-[highlighted]:bg-[var(--glass-subtle-bg)]",
        className,
      )}
      {...props}
    >
      <Select.ItemIndicator className="absolute left-2 inline-flex items-center">
        <Check className="size-3.5" />
      </Select.ItemIndicator>
      <Select.ItemText>{children}</Select.ItemText>
    </Select.Item>
  );
}
