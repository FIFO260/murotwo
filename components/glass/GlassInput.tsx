import type { ComponentPropsWithRef } from "react";

import { cn } from "@/lib/utils";

type GlassInputProps = ComponentPropsWithRef<"input">;

export function GlassInput({ className, ...props }: GlassInputProps) {
  return (
    <input
      className={cn(
        // Unlike GlassCard/GlassPanel, an empty input has no content of its
        // own to read against the background — on a dark enough moment
        // (verified live, a dark patch of the midnight gradient) the
        // borderless fill alone became fully invisible: no border, no text,
        // nothing marking it as a field at all. A hairline border here is a
        // functional affordance for an interactive control, not the
        // rejected card sheen/edge — scoped to GlassInput/GlassSelectTrigger
        // only.
        "rounded-glass-sm border border-white/10 bg-[var(--glass-subtle-bg)] px-3 py-2 text-sm text-text-primary placeholder:text-text-muted",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black",
        className,
      )}
      {...props}
    />
  );
}
