"use client";

import { ChevronDown, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { GlassButton, GlassCard } from "@/components/glass";
import { useIsPhone } from "@/lib/hooks/useIsPhone";
import { cn } from "@/lib/utils";

const FOCUS_RING = cn(
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
  "focus-visible:ring-offset-2 focus-visible:ring-offset-black",
);

export function SettingsSwitch({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
  disabled?: boolean;
}) {
  const descriptionId = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-text-primary">{label}</p>
        <p id={descriptionId} className="text-sm text-text-muted">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "touch-target relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-opacity disabled:opacity-60",
          FOCUS_RING,
          checked ? "bg-accent" : "bg-white/20",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute left-0.5 top-0.5 size-5 rounded-full bg-white transition-transform duration-200 ease-out",
            checked && "translate-x-5",
          )}
        />
      </button>
    </div>
  );
}

/** Two-click delete: the first click arms it, the second deletes; it disarms after 4 s. */
export function ConfirmDeleteButton({
  onConfirm,
  label = "Zmazať",
  disabled,
}: {
  onConfirm: () => void;
  label?: string;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <GlassButton
      type="button"
      variant="ghost"
      disabled={disabled}
      className={cn("px-2 py-1.5 sm:px-3", armed && "bg-negative/15 text-negative hover:text-negative")}
      onClick={() => {
        if (timer.current) clearTimeout(timer.current);
        if (armed) {
          setArmed(false);
          onConfirm();
          return;
        }
        setArmed(true);
        timer.current = setTimeout(() => setArmed(false), 4000);
      }}
    >
      {armed ? "Naozaj zmazať" : label}
    </GlassButton>
  );
}

export function SettingsLinkRow({ href, title, description }: { href: string; title: string; description: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "group -mx-3 flex items-center justify-between gap-4 rounded-glass-sm px-3 py-3 hover:bg-white/5",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-text-primary">{title}</span>
        <span className="block text-sm text-text-muted">{description}</span>
      </span>
      <ExternalLink className="size-4 shrink-0 text-text-muted group-hover:text-text-primary" aria-hidden />
    </Link>
  );
}

export function SettingsSubHeading({ children }: { children: ReactNode }) {
  return <h3 className="text-sm font-semibold text-text-primary">{children}</h3>;
}

/**
 * One settings section. Desktop: always open, anchored for the side index.
 * Phone: a disclosure with a one-line summary, so the page reads as a short
 * list of what can be changed rather than one long scroll (shape N0).
 */
export function SettingsSection({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const isPhone = useIsPhone();
  const panelId = `${id}-panel`;
  const expanded = !isPhone || open;

  return (
    <GlassCard id={id} className="h-auto scroll-mt-20 p-0">
      {isPhone ? (
        <h2>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={onToggle}
            className={cn(
              "flex w-full items-center justify-between gap-3 rounded-glass px-4 py-4 text-left",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            )}
          >
            <span className="min-w-0">
              <span className="block font-display text-lg font-semibold text-text-primary">{title}</span>
              {!expanded && <span className="block truncate text-sm text-text-muted">{summary}</span>}
            </span>
            <ChevronDown
              className={cn("size-5 shrink-0 text-text-muted transition-transform", expanded && "rotate-180")}
              aria-hidden
            />
          </button>
        </h2>
      ) : (
        <h2 className="px-6 pt-5 font-display text-lg font-semibold text-text-primary">{title}</h2>
      )}
      <div id={panelId} hidden={!expanded} className="px-4 pb-5 sm:px-6 sm:pt-4">
        {children}
      </div>
    </GlassCard>
  );
}

export { FOCUS_RING };
