import Link from "next/link";

import { GlassCard, SectionHeader, StatTile } from "@/components/glass";
import type { PortfolioSummary } from "@/types/overview";

export function PortfolioCard({ portfolio }: { portfolio: PortfolioSummary }) {
  const empty = portfolio.valueCents === 0 && portfolio.sparkline.every((value) => value === 0);
  if (empty) {
    // Nothing held yet: say so and point the way, instead of a big "0,00 €" that reads as a verdict (block A).
    return (
      <GlassCard className="flex flex-col gap-2">
        <SectionHeader level="card" title="Portfólio" />
        <p className="text-sm text-text-secondary">Zatiaľ tu nie sú žiadne investície.</p>
        <Link
          href="/financie/investicie"
          className="w-fit rounded-sm text-sm text-text-primary underline decoration-accent decoration-2 underline-offset-4 hover:decoration-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          Pridaj svoje investície
        </Link>
      </GlassCard>
    );
  }
  return (
    <GlassCard className="flex flex-col gap-2">
      <StatTile
        label="Portfólio"
        labelLevel="card"
        value={portfolio.valueCents}
        format="eur"
        changePercent={portfolio.changePercent}
        sparkline={portfolio.sparkline}
      />
      {portfolio.priceNote && <p className="text-xs text-text-muted">{portfolio.priceNote}</p>}
    </GlassCard>
  );
}
