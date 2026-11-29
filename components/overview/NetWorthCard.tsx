import { Info } from "lucide-react";

import { GlassCard, GlassTooltip, StatTile } from "@/components/glass";
import { formatEurCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { NetWorth } from "@/types/overview";

const CHANGE_NOTE =
  "Zmena je za 8 dní. Keď zadáš investície, ktoré už dávno máš, raz skočí nahor — " +
  "započítajú sa ako nové.";

export function NetWorthCard({ netWorth }: { netWorth: NetWorth }) {
  const { breakdown } = netWorth;
  return (
    <GlassCard className="flex flex-col gap-2">
      <StatTile
        label="Čisté imanie"
        labelLevel="card"
        value={netWorth.totalCents}
        format="eur"
        changePercent={netWorth.changePercent}
        sparkline={netWorth.sparkline}
      />
      {breakdown && (breakdown.portfolioCents !== 0 || breakdown.debtsCents !== 0) && (
        <p className="text-xs tabular-nums text-text-muted">
          Účty {formatEurCents(breakdown.accountsCents)}
          {breakdown.portfolioCents !== 0 && ` · investície ${formatEurCents(breakdown.portfolioCents)}`}
          {breakdown.debtsCents !== 0 && ` · dlhy ${breakdown.debtsCents > 0 ? "+" : ""}${formatEurCents(breakdown.debtsCents)}`}
          {breakdown.portfolioCents !== 0 && (
            // A known artefact (F6): investments you already held, entered now, count as new for 8 days.
            <GlassTooltip content={CHANGE_NOTE}>
              <button
                type="button"
                aria-label={`Poznámka k zmene: ${CHANGE_NOTE}`}
                className={cn(
                  "ml-1 inline-flex size-6 items-center justify-center rounded-full align-middle text-text-muted",
                  "hover:text-text-primary focus-visible:outline-none focus-visible:ring-2",
                  "focus-visible:ring-[var(--focus-ring)]",
                )}
              >
                <Info className="size-3.5" aria-hidden />
              </button>
            </GlassTooltip>
          )}
        </p>
      )}
    </GlassCard>
  );
}
