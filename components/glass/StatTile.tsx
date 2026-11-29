"use client";

import gsap from "gsap";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useRef } from "react";

import { GlassBadge } from "@/components/glass/GlassBadge";
import { formatPercentChange } from "@/lib/format";
import { formatEurCents } from "@/lib/money";
import { cn } from "@/lib/utils";

const FORMATTERS = {
  eur: formatEurCents,
  number: (value: number) => String(Math.round(value)),
} as const;

type StatTileProps = {
  label: string;
  /** Raw numeric value — StatTile owns formatting, so the same number can
   * be the count-up tween's live value on every frame. */
  value: number;
  /**
   * A key into FORMATTERS, not a function prop: StatTile is a Client
   * Component, and Server Component callers (every current caller) can't
   * pass plain functions across that boundary — only serializable values.
   */
  format?: keyof typeof FORMATTERS;
  /** Percentage change, e.g. 12.5 or -4.2. Positive/negative color is semantic, not theme-colored. */
  changePercent?: number;
  /** Small set of recent values for the inline sparkline (oldest first). */
  sparkline?: number[];
  className?: string;
  /**
   * "card": the label is the card's title (h2, the card step of the scale) — for a StatTile that is a whole card,
   * so the Overview has one card-title style (F7 block A). Default: a small label above the value.
   */
  labelLevel?: "label" | "card";
};

/**
 * GSAP count-up on mount, not `motion` — "počítadlá čísel" is explicitly
 * GSAP's job in the design system (motion owns stagger/transitions/layout,
 * GSAP owns crossfade + counters + complex sequences; never both on one
 * element). Reduced motion: no tween, show the final value immediately —
 * the number itself still carries the information, just without the count.
 *
 * The rendered HTML holds the real value, not 0 (F6 A10): if the tween never
 * runs or is cut short, the right number is still on screen.
 */
export function StatTile({
  label,
  value,
  format = "number",
  changePercent,
  sparkline,
  className,
  labelLevel = "label",
}: StatTileProps) {
  const formatFn = FORMATTERS[format];
  const valueRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = valueRef.current;
    if (!el) return;

    // The HTML already holds the real value (below); the count-up is decoration on top. Reduced motion or a
    // hidden tab (no animation frames — the tween would never move) keep that value as it is.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) {
      el.textContent = formatFn(value);
      return;
    }

    const counter = { current: 0 };
    const tween = gsap.to(counter, {
      current: value,
      duration: 1,
      ease: "power2.out",
      onUpdate: () => {
        el.textContent = formatFn(Math.round(counter.current));
      },
    });

    return () => {
      tween.kill();
      // Cut short (navigation, a new value, route hidden): never leave a half-counted number behind.
      el.textContent = formatFn(value);
    };
  }, [value, formatFn]);

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {labelLevel === "card" ? (
        <h2 className="text-balance font-display text-lg font-semibold text-text-primary">{label}</h2>
      ) : (
        <p className="text-sm text-text-muted">{label}</p>
      )}
      <p ref={valueRef} className="font-display text-3xl font-semibold tabular-nums text-text-primary">
        {formatFn(value)}
      </p>
      <div className="flex items-center gap-3">
        {changePercent !== undefined && <ChangeBadge changePercent={changePercent} />}
        {sparkline && sparkline.length > 1 && (
          <Sparkline values={sparkline} positive={(changePercent ?? 0) >= 0} />
        )}
      </div>
    </div>
  );
}

// A GlassBadge pill, not bare colored text: bare text had almost no
// background and read as too small/faint against the glass (step 29 fix).
function ChangeBadge({ changePercent }: { changePercent: number }) {
  const isPositive = changePercent >= 0;
  const Icon = isPositive ? TrendingUp : TrendingDown;

  return (
    <GlassBadge tone={isPositive ? "positive" : "negative"} className="text-sm tabular-nums">
      <Icon className="size-3.5" aria-hidden />
      {formatPercentChange(changePercent)}
    </GlassBadge>
  );
}

function Sparkline({ values, positive }: { values: number[]; positive: boolean }) {
  const width = 64;
  const height = 24;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - ((value - min) / range) * height;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={positive ? "text-positive" : "text-negative"}
      aria-hidden
    >
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth={1.5} />
    </svg>
  );
}
