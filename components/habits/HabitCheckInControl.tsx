"use client";

import { Check, Minus, Plus } from "lucide-react";

import { GlassCheckbox } from "@/components/glass";
import { PulseOnChange } from "@/components/habits/PulseOnChange";
import { formatHabitCount } from "@/lib/habits/format";
import { cn } from "@/lib/utils";

type HabitCheckInControlProps = {
  label: string;
  /** null = boolean habit (checkbox); otherwise today's numeric target. */
  targetCount: number | null;
  /** Shown after the count ("3/8 pohárov") — null when the owner left it empty. */
  targetUnit?: string | null;
  /** Today's logged count — ignored for boolean habits. */
  count: number;
  /** Always receives the new absolute count, never a delta — matches `setHabitLog`'s absolute-value contract. */
  onChange: (count: number) => void;
  /**
   * "compact" (Overview card): count + a single "+1" button — one click,
   * one glass, no way to undo from here (matches the spec's "one-click
   * check-in" promise without a stepper crowding the bento card).
   * "full" (habit's own list/detail, more room): a "−/count/+" stepper.
   */
  variant?: "compact" | "full";
  disabled?: boolean;
};

// size-8 (32px) on phones — the F4 critique's mobile tap-target floor for
// check-in, which is used several times a day one-handed; desktop keeps
// the tighter size-7 since a pointer doesn't need the extra area.
const stepButtonClass = cn(
  "flex size-8 shrink-0 items-center justify-center rounded-glass-sm bg-[var(--glass-subtle-bg)] text-text-secondary sm:size-7",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
  "disabled:pointer-events-none disabled:opacity-50",
);

/**
 * Met (count ≥ target, overshoot included — "4/3 strany ✓" is a legitimate
 * day, see F4 plan §14) gets the semantic positive tint plus a check
 * glyph, so done reads differently from in-progress without relying on
 * color alone.
 */
function CountLabel({ count, targetCount, targetUnit }: { count: number; targetCount: number; targetUnit: string | null }) {
  const met = count >= targetCount;
  return (
    <PulseOnChange
      value={count}
      className={cn("gap-1 whitespace-nowrap tabular-nums", met ? "text-positive" : "text-text-primary")}
    >
      {formatHabitCount(count, targetCount, targetUnit)}
      {met && <Check className="size-3.5" strokeWidth={3} aria-label="splnené" />}
    </PulseOnChange>
  );
}

export function HabitCheckInControl({
  label,
  targetCount,
  targetUnit = null,
  count,
  onChange,
  variant = "full",
  disabled,
}: HabitCheckInControlProps) {
  if (targetCount === null) {
    return (
      <GlassCheckbox
        checked={count >= 1}
        disabled={disabled}
        aria-label={`Odfajknúť návyk: ${label}`}
        onCheckedChange={(checked) => onChange(checked === true ? 1 : 0)}
        className="size-8 sm:size-6"
      />
    );
  }

  if (variant === "compact") {
    return (
      <div className="flex items-center gap-2 text-xs">
        <CountLabel count={count} targetCount={targetCount} targetUnit={targetUnit} />
        <button
          type="button"
          disabled={disabled}
          aria-label={`Pripočítať jeden k návyku: ${label}`}
          onClick={() => onChange(count + 1)}
          className={stepButtonClass}
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={disabled || count <= 0}
        aria-label={`Odpočítať jeden od návyku: ${label}`}
        onClick={() => onChange(Math.max(0, count - 1))}
        className={stepButtonClass}
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <span className="min-w-12 justify-center text-center text-sm">
        <CountLabel count={count} targetCount={targetCount} targetUnit={targetUnit} />
      </span>
      <button
        type="button"
        disabled={disabled}
        aria-label={`Pripočítať jeden k návyku: ${label}`}
        onClick={() => onChange(count + 1)}
        className={stepButtonClass}
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
