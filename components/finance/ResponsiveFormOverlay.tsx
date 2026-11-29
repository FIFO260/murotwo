"use client";

import type { ReactNode } from "react";

import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
  GlassSheet,
  GlassSheetContent,
  GlassSheetDescription,
  GlassSheetTitle,
} from "@/components/glass";
import { useIsPhone } from "@/lib/hooks/useIsPhone";

/**
 * A form overlay: centred dialog on desktop, bottom sheet on phones — the same
 * split quick entry uses, so finance forms you fill on the phone sit at the
 * thumb and above the keyboard (savings shape review, 24. 11. 2026).
 */
export function ResponsiveFormOverlay({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const isPhone = useIsPhone();
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };

  if (isPhone) {
    return (
      <GlassSheet open={open} onOpenChange={onOpenChange}>
        <GlassSheetContent
          side="bottom"
          className="max-h-[92dvh] overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5"
        >
          <GlassSheetTitle className="pr-9 font-display text-lg font-semibold">{title}</GlassSheetTitle>
          <GlassSheetDescription className="text-sm text-text-muted">{description}</GlassSheetDescription>
          {children}
        </GlassSheetContent>
      </GlassSheet>
    );
  }

  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent className="max-w-md">
        <GlassDialogTitle className="pr-9 font-display text-lg font-semibold">{title}</GlassDialogTitle>
        <GlassDialogDescription className="text-sm text-text-muted">{description}</GlassDialogDescription>
        {children}
      </GlassDialogContent>
    </GlassDialog>
  );
}
