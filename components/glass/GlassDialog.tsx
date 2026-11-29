"use client";

import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import type { ComponentPropsWithoutRef } from "react";

import { glassSurface } from "@/lib/glass";
import { cn } from "@/lib/utils";

export const GlassDialog = Dialog.Root;
export const GlassDialogTrigger = Dialog.Trigger;
export const GlassDialogTitle = Dialog.Title;
export const GlassDialogDescription = Dialog.Description;
export const GlassDialogClose = Dialog.Close;

type GlassDialogContentProps = ComponentPropsWithoutRef<typeof Dialog.Content>;

export function GlassDialogContent({ className, children, ...props }: GlassDialogContentProps) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
      <Dialog.Content
        className={glassSurface(
          "strong",
          cn(
            "fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 p-6 text-text-primary",
            className,
          ),
        )}
        {...props}
      >
        {children}
        {/* 36px hit area around the 16px icon (was the icon alone: 16×16, F5 E1 critique). */}
        <Dialog.Close className="absolute right-2.5 top-2.5 flex size-9 items-center justify-center rounded-glass-sm text-text-muted hover:bg-white/5 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]">
          <X className="size-4" aria-hidden />
          <span className="sr-only">Zavrieť</span>
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
