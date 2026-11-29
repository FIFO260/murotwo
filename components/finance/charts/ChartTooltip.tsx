"use client";

import { glassSurface } from "@/lib/glass";
import { formatEurCents } from "@/lib/money";

type ChartTooltipProps = {
  active?: boolean;
  payload?: { name?: string; value?: number; color?: string; fill?: string }[];
  label?: string;
};

/** Shared glass-styled tooltip for every finance chart — Recharts' default tooltip doesn't fit the dark glass theme. */
export function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className={glassSurface("strong", "rounded-glass-sm px-3 py-2 text-xs text-text-primary")}>
      {label && <p className="mb-1 text-text-muted">{label}</p>}
      <div className="flex flex-col gap-1">
        {payload.map((entry, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: entry.color ?? entry.fill }} />
            {entry.name && <span className="text-text-secondary">{entry.name}</span>}
            <span className="tabular-nums">{formatEurCents(entry.value ?? 0)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
