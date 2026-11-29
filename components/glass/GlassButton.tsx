import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentPropsWithRef } from "react";

import { cn } from "@/lib/utils";

// Hover/active feedback is opacity-only (transition-opacity), per DESIGN.md's
// "animate only transform/opacity" rule — no transition-colors/filter here.
const glassButtonVariants = cva(
  cn(
    "inline-flex items-center justify-center gap-2 rounded-glass-sm text-sm font-medium transition-opacity",
    "focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50",
    // ring-offset matters here: the primary variant's own background IS
    // --accent, same as --focus-ring, so a bare ring with no offset gap
    // would blend invisibly into the button's own fill. The offset creates
    // a visible dark notch between fill and ring on every variant.
    "focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black",
  ),
  {
    variants: {
      variant: {
        // text-accent-foreground, not text-primary: white-on-accent measured
        // below AA on 3 of 4 themes (colorize pass, see globals.css).
        primary: "bg-accent text-accent-foreground hover:opacity-90",
        // Flat glass: no border, separation from fill + blur alone.
        secondary: "bg-[var(--glass-strong-bg)] text-text-primary hover:opacity-80",
        // A secondary action standing on the bare background (page header), not inside a glass card (block L).
        // Its label carries WCAG (white on this fill ≥ 12:1 over any frame; a labelled button's outline needs no
        // 3:1 under 1.4.11). The solid fill plus GlassInput's hairline — the one sanctioned edge, for interactive
        // controls — keep its shape readable over a bright photo or video too.
        backdrop: "border border-white/15 bg-[var(--glass-solid-bg)] text-text-primary hover:opacity-85",
        // bg/text hover here is an instant (untransitioned) swap — base only
        // transitions opacity, so this never animates color/background.
        ghost: "text-text-secondary hover:bg-white/5 hover:text-text-primary",
        icon: "touch-target size-9 shrink-0 p-0 text-text-secondary hover:bg-white/5 hover:text-text-primary",
      },
    },
    defaultVariants: {
      variant: "primary",
    },
    compoundVariants: [
      {
        variant: ["primary", "secondary", "backdrop", "ghost"],
        class: "px-4 py-2",
      },
    ],
  },
);

type GlassButtonProps = ComponentPropsWithRef<"button"> & VariantProps<typeof glassButtonVariants>;

export function GlassButton({ className, variant, ...props }: GlassButtonProps) {
  return <button className={cn(glassButtonVariants({ variant }), className)} {...props} />;
}
