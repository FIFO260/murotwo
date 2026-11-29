import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type ProgressRingProps = {
  /** 0-100 */
  value: number;
  size?: number;
  strokeWidth?: number;
  label?: ReactNode;
  /** Accessible name; defaults to "Progres N %". */
  ariaLabel?: string;
  className?: string;
};

export function ProgressRing({ value, size = 64, strokeWidth = 6, label, ariaLabel, className }: ProgressRingProps) {
  const clamped = Math.min(100, Math.max(0, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div
      role="img"
      aria-label={ariaLabel ?? `Progres ${Math.round(clamped)} %`}
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--text-disabled)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
        {/* No CSS transition here: stroke-dashoffset isn't transform/opacity,
            so it falls outside the project's animation rule (DESIGN.md
            Do/Don't). A fill-in entrance animation belongs in the step 27
            animate/delight pass, done via motion's SVG support instead. */}
      </svg>
      <span aria-hidden className="absolute text-sm font-semibold tabular-nums text-text-primary">
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}
