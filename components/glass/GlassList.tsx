import type { ComponentPropsWithoutRef, ComponentPropsWithRef, ReactNode } from "react";

import { cn } from "@/lib/utils";

type GlassListProps = ComponentPropsWithoutRef<"ul">;

/**
 * Row-list primitive for things like transactions, accounts and recurring
 * payments — an <ul> rather than a <table> so rows can stack on mobile
 * without a colspan-collapse. Rows carry their own hover affordance; the
 * list itself is just spacing, no card/edge of its own (it's meant to sit
 * inside a GlassCard/GlassPanel).
 */
export function GlassList({ className, children, ...props }: GlassListProps) {
  return (
    <ul className={cn("flex flex-col gap-1", className)} {...props}>
      {children}
    </ul>
  );
}

type GlassListRowProps = ComponentPropsWithRef<"li"> & {
  leading?: ReactNode;
  trailing?: ReactNode;
};

// `ref` taken as a normal prop (React 19 — no forwardRef needed): F3's
// draggable Zoznam/Projekty rows need it for dnd-kit's useSortable
// setNodeRef, which must attach to this row's actual DOM node.
export function GlassListRow({ leading, trailing, children, className, ref, ...props }: GlassListRowProps) {
  return (
    <li
      ref={ref}
      className={cn(
        "flex items-center gap-3 rounded-glass-sm px-2 py-2 text-sm hover:bg-[var(--glass-subtle-bg)]",
        className,
      )}
      {...props}
    >
      {leading && <span className="shrink-0 text-text-muted">{leading}</span>}
      <span className="min-w-0 flex-1 truncate text-text-secondary">{children}</span>
      {trailing && (
        <span className="shrink-0 text-right tabular-nums text-text-primary">{trailing}</span>
      )}
    </li>
  );
}
