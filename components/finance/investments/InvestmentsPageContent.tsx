"use client";

import { AlertTriangle, ChevronDown, ChevronRight, Plus, RefreshCw, TrendingUp } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ConfirmButton } from "@/components/calendar/ConfirmButton";
import { ChartTooltip } from "@/components/finance/charts/ChartTooltip";
import { ResponsiveFormOverlay } from "@/components/finance/ResponsiveFormOverlay";
import {
  EmptyState,
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassCheckbox,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
  GlassSheet,
  GlassSheetContent,
  GlassSheetDescription,
  GlassSheetTitle,
} from "@/components/glass";
import { addDaysISO, daysBetweenISO } from "@/lib/dates";
import { decimalFromCents, decimalToString, formatDecimal, mulToCents, parseDecimal } from "@/lib/decimal";
import type { TradeType } from "@/lib/finance/calc/portfolio";
import {
  addTrade,
  archiveAsset,
  checkEodhdSymbol,
  createAsset,
  deleteAsset,
  deleteTrade,
  refreshPrices,
  setPrice,
  unarchiveAsset,
  updateAsset,
} from "@/lib/finance/investments/actions";
import type { AssetView, InvestmentsData } from "@/lib/finance/investments/queries";
import { formatIsoDate } from "@/lib/format";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { formatCentsForInput, formatEurCents, parseEurInputToCents } from "@/lib/money";
import { cn } from "@/lib/utils";

// F6 A7 — investments per the approved shape (the owner, 25. 11. 2026): value and
// total gain first, then positions; sold assets keep their realised result
// under "Predané"; brokers are accounts; trades can move the broker account.

export type InvestmentAccountOption = { id: string; name: string; type: string };
export type BrokerCash = { id: string; name: string; balanceCents: number };

const STALE_SNAPSHOT_DAYS = 45;
const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "CZK"] as const;
const ACCOUNT_HINT = "Kategória Investície — nepočíta sa do príjmov ani výdavkov.";

const TRADE_LABELS: Record<TradeType, string> = {
  buy: "Nákup",
  sell: "Predaj",
  dividend: "Dividenda",
  fee: "Poplatok",
  contribution: "Vklad",
  withdrawal: "Výber",
};

function formatMoney(currency: string, cents: number) {
  return new Intl.NumberFormat("sk-SK", { style: "currency", currency }).format(cents / 100);
}

/** A close (decimal text, currency units) for display: 2 to 4 decimals, like money ("118,40 €", "0,3418 €"). */
function formatClose(currency: string, close: string) {
  const value = parseDecimal(close);
  if (value === null) return "—";
  const [whole, fraction = ""] = formatDecimal(value, 4).split(",");
  return `${whole},${fraction.padEnd(2, "0")} ${currency === "EUR" ? "€" : currency}`;
}

function formatPercent(value: number) {
  const number = new Intl.NumberFormat("sk-SK", { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(value);
  return `${value > 0 ? "+" : ""}${number} %`;
}

function signed(cents: number) {
  return `${cents > 0 ? "+" : ""}${formatEurCents(cents)}`;
}

function days(count: number) {
  return `${count} ${count === 1 ? "deň" : count < 5 ? "dni" : "dní"}`;
}

function kindLabel(asset: AssetView) {
  return asset.kind === "managed" ? "spravované portfólio" : asset.kind === "etf" ? "ETF" : asset.kind === "stock" ? "akcia" : "krypto";
}

export function InvestmentsPageContent({
  data,
  accounts,
  brokerCash,
  todayISO,
}: {
  data: InvestmentsData;
  accounts: InvestmentAccountOption[];
  brokerCash: BrokerCash[];
  todayISO: string;
}) {
  const [detailId, setDetailId] = useState<string | null>(null);
  const [trade, setTrade] = useState<{ session: number; assetId: string | null } | null>(null);
  const [managed, setManaged] = useState<{ session: number; assetId: string; mode: "contribution" | "withdrawal" | "snapshot" } | null>(
    null,
  );
  const [pricing, setPricing] = useState<{ session: number; assetId: string } | null>(null);
  const [assetForm, setAssetForm] = useState<{ session: number; editId: string | null } | null>(null);
  const [showSold, setShowSold] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const refresh = useServerAction(refreshPrices, { successMessage: "Ceny sú aktuálne." });

  const all = [...data.assets, ...data.archived];
  const held = data.assets.filter((asset) => !asset.sold && (asset.kind === "managed" || asset.trades.length > 0 || asset.priceDate));
  const sold = data.assets.filter((asset) => asset.sold);
  const empty = data.assets.filter((asset) => !asset.sold && !held.includes(asset));
  const positions = [...held, ...empty].sort((a, b) => b.valueEurCents - a.valueEurCents);
  const { totals } = data;
  const percent = totals.investedEurCents === 0 ? 0 : (totals.totalGainEurCents / totals.investedEurCents) * 100;
  const tradeable = data.assets.filter((asset) => asset.kind !== "managed");

  const detail = all.find((asset) => asset.id === detailId) ?? null;
  const managedAsset = all.find((asset) => asset.id === managed?.assetId) ?? null;
  const pricingAsset = all.find((asset) => asset.id === pricing?.assetId) ?? null;
  const editing = all.find((asset) => asset.id === assetForm?.editId) ?? null;

  if (all.length === 0) {
    return (
      <>
        <EmptyState
          icon={TrendingUp}
          title="Zatiaľ žiadne investície"
          description="Pridaj ETF, akciu alebo spravované portfólio — aj s tým, čo už vlastníš."
          action={
            <GlassButton onClick={() => setAssetForm({ session: Date.now(), editId: null })}>
              <Plus className="size-4" aria-hidden />
              Nové aktívum
            </GlassButton>
          }
        />
        <AssetForm
          key={assetForm ? `asset-${assetForm.session}` : "asset-closed"}
          open={assetForm !== null}
          asset={null}
          accounts={accounts}
          eodhdConfigured={data.eodhdConfigured}
          todayISO={todayISO}
          onClose={() => setAssetForm(null)}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <GlassCard className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-text-secondary">Hodnota portfólia</p>
            <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">
              {formatEurCents(totals.valueEurCents)}
            </p>
            <p className="mt-1 text-sm tabular-nums">
              <span className={totals.totalGainEurCents >= 0 ? "text-positive" : "text-negative"}>
                {signed(totals.totalGainEurCents)}
                {totals.investedEurCents > 0 && ` · ${formatPercent(percent)}`}
              </span>
              <span className="text-text-muted"> zisk spolu · vložené {formatEurCents(totals.investedEurCents)}</span>
            </p>
            {totals.dayChangeEurCents !== 0 && (
              <p className="mt-0.5 text-xs tabular-nums text-text-muted">
                Za posledný obchodný deň{" "}
                <span className={totals.dayChangeEurCents >= 0 ? "text-positive" : "text-negative"}>
                  {signed(totals.dayChangeEurCents)}
                </span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {tradeable.length > 0 && (
              <GlassButton onClick={() => setTrade({ session: Date.now(), assetId: null })}>
                <Plus className="size-4" aria-hidden />
                Nový obchod
              </GlassButton>
            )}
            <GlassButton variant="secondary" onClick={() => setAssetForm({ session: Date.now(), editId: null })}>
              Nové aktívum
            </GlassButton>
          </div>
        </div>

        {data.history.length > 1 && <ValueChart data={data.history} />}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
          {data.eodhdConfigured ? (
            <>
              <span>
                {data.pricesAsOf ? `Ceny k ${formatIsoDate(data.pricesAsOf)} · EODHD` : "Ceny z EODHD"}, kurzy ECB
              </span>
              <button
                type="button"
                disabled={refresh.isPending}
                onClick={() => refresh.run()}
                className="inline-flex min-h-8 items-center gap-1 rounded-glass-sm px-1.5 text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50"
              >
                <RefreshCw className={cn("size-3.5", refresh.isPending && "motion-safe:animate-spin")} aria-hidden />
                Obnoviť ceny
              </button>
            </>
          ) : (
            <span>Ceny zadávaš ručne — automatické z EODHD sa zapnú s kľúčom. Kurzy ECB.</span>
          )}
          {/* No key is already said above; a refused key or the daily limit is said here (block J). */}
          {data.eodhdConfigured && data.priceNote && <span className="basis-full">{data.priceNote}</span>}
        </div>
      </GlassCard>

      <section aria-labelledby="positions-heading" className="flex flex-col gap-2">
        <h2 id="positions-heading" className="text-sm font-medium text-text-secondary">
          Pozície
        </h2>
        {positions.length === 0 ? (
          <p className="text-sm text-text-muted">Nič nedržíš — predané pozície sú nižšie.</p>
        ) : (
          <GlassCard className="p-2">
            <ul className="flex flex-col">
              {positions.map((asset) => (
                <PositionRow key={asset.id} asset={asset} todayISO={todayISO} onOpen={() => setDetailId(asset.id)} />
              ))}
            </ul>
          </GlassCard>
        )}
        <Allocation assets={positions} total={totals.valueEurCents} />
        {brokerCash.length > 0 && (
          <p className="text-xs text-text-muted">
            Hotovosť u brokerov:{" "}
            {brokerCash.map((cash, index) => (
              <span key={cash.id} className="tabular-nums">
                {index > 0 && " · "}
                {cash.name} {formatEurCents(cash.balanceCents)}
              </span>
            ))}{" "}
            — vedie sa v Účtoch.
          </p>
        )}
      </section>

      <Collapsible label="Predané" count={sold.length} open={showSold} onToggle={() => setShowSold((value) => !value)}>
        {sold.map((asset) => (
          <li key={asset.id}>
            <button
              type="button"
              onClick={() => setDetailId(asset.id)}
              className="flex w-full items-center gap-3 rounded-glass-sm px-2 py-2 text-left hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span className="min-w-0 flex-1 truncate text-sm">
                <span className="font-medium text-text-primary">{asset.symbol}</span>
                <span className="text-text-secondary"> {asset.name}</span>
              </span>
              <span className="shrink-0 text-right text-sm tabular-nums">
                <span className="block text-xs text-text-muted">výsledok</span>
                <span className={asset.totalGainEurCents >= 0 ? "text-positive" : "text-negative"}>
                  {signed(asset.totalGainEurCents)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </Collapsible>

      <Collapsible
        label="Archivované"
        count={data.archived.length}
        open={showArchived}
        onToggle={() => setShowArchived((value) => !value)}
      >
        {data.archived.map((asset) => (
          <li key={asset.id}>
            <button
              type="button"
              onClick={() => setDetailId(asset.id)}
              className="flex w-full items-center gap-3 rounded-glass-sm px-2 py-2 text-left text-sm hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span className="font-medium text-text-primary">{asset.symbol}</span>
              <span className="min-w-0 flex-1 truncate text-text-secondary">{asset.name}</span>
            </button>
          </li>
        ))}
      </Collapsible>

      <AssetDetailSheet
        asset={detail}
        accounts={accounts}
        todayISO={todayISO}
        onClose={() => setDetailId(null)}
        onTrade={() => detail && setTrade({ session: Date.now(), assetId: detail.id })}
        onManaged={(mode) => detail && setManaged({ session: Date.now(), assetId: detail.id, mode })}
        onPrice={() => detail && setPricing({ session: Date.now(), assetId: detail.id })}
        onEdit={() => detail && setAssetForm({ session: Date.now(), editId: detail.id })}
      />

      <TradeForm
        key={trade ? `trade-${trade.session}` : "trade-closed"}
        open={trade !== null}
        assets={tradeable}
        accounts={accounts}
        initialAssetId={trade?.assetId ?? null}
        todayISO={todayISO}
        onClose={() => setTrade(null)}
      />

      <ManagedForm
        key={managed ? `managed-${managed.session}` : "managed-closed"}
        asset={managedAsset}
        mode={managed?.mode ?? "contribution"}
        accounts={accounts}
        todayISO={todayISO}
        onClose={() => setManaged(null)}
      />

      <PriceForm
        key={pricing ? `price-${pricing.session}` : "price-closed"}
        asset={pricingAsset}
        todayISO={todayISO}
        onClose={() => setPricing(null)}
      />

      <AssetForm
        key={assetForm ? `asset-${assetForm.session}` : "asset-closed"}
        open={assetForm !== null}
        asset={editing}
        accounts={accounts}
        eodhdConfigured={data.eodhdConfigured}
        todayISO={todayISO}
        onClose={() => setAssetForm(null)}
      />
    </div>
  );
}

function Collapsible({
  label,
  count,
  open,
  onToggle,
  children,
}: {
  label: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <section>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex items-center gap-1.5 rounded-glass-sm text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <ChevronDown className={cn("size-4", !open && "-rotate-90")} aria-hidden />
        {label} · <span className="tabular-nums">{count}</span>
      </button>
      {open && (
        <GlassCard className="mt-3 p-2">
          <ul className="flex flex-col">{children}</ul>
        </GlassCard>
      )}
    </section>
  );
}

function ValueChart({ data }: { data: InvestmentsData["history"] }) {
  const gradientId = useId();
  const chartData = data.map((point) => ({
    label: formatIsoDate(point.date),
    Hodnota: point.valueEurCents,
    Vložené: point.investedEurCents,
  }));
  return (
    <figure aria-label="Vývoj hodnoty a vložených peňazí" className="-mx-2">
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-subtle-bg)" vertical={false} />
          <XAxis dataKey="label" stroke="var(--text-muted)" tickLine={false} axisLine={false} fontSize={12} minTickGap={24} />
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Tooltip content={<ChartTooltip />} />
          <Area type="monotone" dataKey="Vložené" stroke="var(--text-muted)" strokeDasharray="4 4" fill="none" strokeWidth={1.5} />
          <Area type="monotone" dataKey="Hodnota" stroke="var(--accent)" fill={`url(#${gradientId})`} strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
      <figcaption className="flex gap-4 px-2 text-xs text-text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-accent" aria-hidden /> Hodnota
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t border-dashed border-text-muted" aria-hidden /> Vložené
        </span>
      </figcaption>
    </figure>
  );
}

function PositionRow({ asset, todayISO, onOpen }: { asset: AssetView; todayISO: string; onOpen: () => void }) {
  const percent = asset.investedEurCents === 0 ? 0 : (asset.unrealizedEurCents / asset.investedEurCents) * 100;
  const managed = asset.kind === "managed";
  const snapshotAge = managed && asset.priceDate ? daysBetweenISO(asset.priceDate, todayISO) : 0;

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 rounded-glass-sm px-2 py-2.5 text-left hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: asset.color }} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="text-sm font-medium text-text-primary">{asset.symbol}</span>
            <span className="truncate text-sm text-text-secondary">{asset.name}</span>
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-text-muted">
            {managed ? (
              <>
                {asset.priceDate ? (
                  <span className="whitespace-nowrap">hodnota k {formatIsoDate(asset.priceDate)}</span>
                ) : (
                  <span>zatiaľ bez hodnoty</span>
                )}
                {(!asset.priceDate || snapshotAge > STALE_SNAPSHOT_DAYS) && <GlassBadge tone="warning">Aktualizuj hodnotu</GlassBadge>}
              </>
            ) : (
              <>
                <span className="whitespace-nowrap">{asset.quantity} ks</span>
                {asset.latestClose && (
                  <span className="whitespace-nowrap">· cena {formatClose(asset.currency, asset.latestClose)}</span>
                )}
                {(asset.priceMissing || asset.rateMissing) && <GlassBadge tone="warning">Bez ceny</GlassBadge>}
              </>
            )}
          </span>
        </span>
        <span className="shrink-0 text-right tabular-nums">
          <span className="block text-sm font-medium text-text-primary">{formatEurCents(asset.valueEurCents)}</span>
          <span className={cn("block text-xs", asset.unrealizedEurCents >= 0 ? "text-positive" : "text-negative")}>
            {signed(asset.unrealizedEurCents)} · {formatPercent(percent)}
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-text-muted" aria-hidden />
      </button>
    </li>
  );
}

function Allocation({ assets, total }: { assets: AssetView[]; total: number }) {
  const shown = assets.filter((asset) => asset.valueEurCents > 0);
  if (total <= 0 || shown.length < 2) return null;
  return (
    <div className="flex flex-col gap-2 px-1">
      <div className="flex h-2 overflow-hidden rounded-full" role="img" aria-label="Rozloženie portfólia podľa aktív">
        {shown.map((asset) => (
          <span key={asset.id} style={{ width: `${(asset.valueEurCents / total) * 100}%`, backgroundColor: asset.color }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
        {shown.map((asset) => (
          <li key={asset.id} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: asset.color }} aria-hidden />
            {asset.symbol}
            <span className="tabular-nums text-text-muted">
              {new Intl.NumberFormat("sk-SK", { maximumFractionDigits: 0 }).format((asset.valueEurCents / total) * 100)} %
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AssetDetailSheet({
  asset,
  accounts,
  todayISO,
  onClose,
  onTrade,
  onManaged,
  onPrice,
  onEdit,
}: {
  asset: AssetView | null;
  accounts: InvestmentAccountOption[];
  todayISO: string;
  onClose: () => void;
  onTrade: () => void;
  onManaged: (mode: "contribution" | "withdrawal" | "snapshot") => void;
  onPrice: () => void;
  onEdit: () => void;
}) {
  const removeTrade = useServerAction(deleteTrade);
  const archive = useServerAction(archiveAsset, { successMessage: "Aktívum archivované.", onSuccess: onClose });
  const restore = useServerAction(unarchiveAsset, { successMessage: "Aktívum obnovené." });
  const remove = useServerAction(deleteAsset, { successMessage: "Aktívum zmazané.", onSuccess: onClose });
  const managed = asset?.kind === "managed";
  const snapshotAge = asset && managed && asset.priceDate ? daysBetweenISO(asset.priceDate, todayISO) : 0;
  const account = accounts.find((option) => option.id === asset?.accountId)?.name;

  return (
    <GlassSheet open={asset !== null} onOpenChange={(open) => !open && onClose()}>
      <GlassSheetContent side="responsive" className="flex flex-col gap-4 overflow-y-auto">
        {asset && (
          <>
            <div className="pr-8">
              <GlassSheetTitle className="font-display text-lg font-semibold">
                {asset.symbol} · {asset.name}
              </GlassSheetTitle>
              <GlassSheetDescription className="text-sm text-text-muted">
                {[managed ? asset.broker : account, kindLabel(asset), asset.currency, asset.priceProvider === "manual" && !managed ? "ručná cena" : null, asset.archived ? "archivované" : null]
                  .filter(Boolean)
                  .join(" · ")}
              </GlassSheetDescription>
            </div>

            {managed && (!asset.priceDate || snapshotAge > STALE_SNAPSHOT_DAYS) && (
              <p className="flex items-start gap-2 rounded-glass-sm bg-white/5 p-3 text-sm text-text-secondary">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                {asset.priceDate
                  ? `Posledná hodnota je ${days(snapshotAge)} stará. Pozri ju v appke ${asset.broker ?? "správcu"} a zapíš.`
                  : "Zatiaľ bez hodnoty — počíta sa vloženou sumou. Zapíš hodnotu z appky správcu."}
              </p>
            )}
            {!managed && (asset.priceMissing || asset.rateMissing) && !asset.sold && (
              <p className="flex items-start gap-2 rounded-glass-sm bg-white/5 p-3 text-sm text-text-secondary">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                {asset.rateMissing
                  ? `Kurz ${asset.currency} sa teraz nepodarilo načítať — hodnota je zatiaľ nákupná cena.`
                  : "Zatiaľ bez ceny — hodnota je nákupná cena. Zadaj cenu ručne."}
              </p>
            )}

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {!asset.sold && <Stat label="Hodnota">{formatEurCents(asset.valueEurCents)}</Stat>}
              {!asset.sold && <Stat label="Vložené">{formatEurCents(asset.investedEurCents)}</Stat>}
              <Stat label="Zisk spolu">
                <span className={asset.totalGainEurCents >= 0 ? "text-positive" : "text-negative"}>
                  {signed(asset.totalGainEurCents)}
                </span>
              </Stat>
              {managed ? (
                asset.priceDate && <Stat label="Hodnota k">{formatIsoDate(asset.priceDate)}</Stat>
              ) : (
                <>
                  {!asset.sold && <Stat label="Kusy">{asset.quantity}</Stat>}
                  {!asset.sold && asset.averageEurCents > 0 && (
                    <Stat label="Priemerná cena v EUR">{formatEurCents(asset.averageEurCents)}</Stat>
                  )}
                  {asset.latestClose && asset.priceDate && (
                    <Stat label={`Cena k ${formatIsoDate(asset.priceDate)}`}>{formatClose(asset.currency, asset.latestClose)}</Stat>
                  )}
                  {asset.realizedEurCents !== 0 && <Stat label="Realizované">{signed(asset.realizedEurCents)}</Stat>}
                  {asset.dividendsEurCents !== 0 && <Stat label="Dividendy">{formatEurCents(asset.dividendsEurCents)}</Stat>}
                  {asset.feesEurCents !== 0 && <Stat label="Poplatky">{formatEurCents(asset.feesEurCents)}</Stat>}
                </>
              )}
            </dl>

            {!asset.archived && (
              <div className="flex flex-wrap gap-2">
                {managed ? (
                  <>
                    <GlassButton onClick={() => onManaged("snapshot")}>Aktualizovať hodnotu</GlassButton>
                    <GlassButton variant="secondary" onClick={() => onManaged("contribution")}>
                      Vklad
                    </GlassButton>
                    <GlassButton variant="secondary" onClick={() => onManaged("withdrawal")}>
                      Výber
                    </GlassButton>
                  </>
                ) : (
                  <>
                    <GlassButton onClick={onTrade}>Nový obchod</GlassButton>
                    <GlassButton variant="secondary" onClick={onPrice}>
                      Zadať cenu ručne
                    </GlassButton>
                  </>
                )}
              </div>
            )}

            <section aria-labelledby="asset-history">
              <h3 id="asset-history" className="text-xs text-text-muted">
                História
              </h3>
              {asset.trades.length === 0 ? (
                <p className="mt-2 text-sm text-text-muted">Zatiaľ žiadny obchod.</p>
              ) : (
                <ul className="mt-1.5 flex flex-col">
                  {asset.trades.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 border-t border-white/5 py-2 first:border-t-0">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-text-primary">
                          {TRADE_LABELS[t.type]}
                          {t.quantity !== null && <span className="tabular-nums text-text-secondary"> · {t.quantity} ks</span>}
                        </span>
                        <span className="block truncate text-xs text-text-muted">
                          {[
                            formatIsoDate(t.date),
                            t.currency !== "EUR" ? formatMoney(t.currency, t.amountCents) : null,
                            t.feeEurCents > 0 ? `poplatok ${formatEurCents(t.feeEurCents)}` : null,
                            t.transaction ? "aj na účte" : null,
                            t.note,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <span className="text-sm tabular-nums text-text-primary">{formatEurCents(t.amountEurCents)}</span>
                      <ConfirmButton
                        label="Zmazať"
                        confirmLabel={t.transaction ? "Zmazať aj transakciu?" : "Naozaj zmazať?"}
                        disabled={removeTrade.isPending}
                        onConfirm={() => removeTrade.run({ id: t.id })}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-white/5 pt-4">
              <GlassButton variant="secondary" onClick={onEdit}>
                Upraviť
              </GlassButton>
              {asset.archived ? (
                <GlassButton variant="ghost" disabled={restore.isPending} onClick={() => restore.run({ id: asset.id })}>
                  Obnoviť
                </GlassButton>
              ) : (
                <GlassButton variant="ghost" disabled={archive.isPending} onClick={() => archive.run({ id: asset.id })}>
                  Archivovať
                </GlassButton>
              )}
              {asset.trades.length === 0 && (
                <ConfirmButton
                  label="Zmazať aktívum"
                  confirmLabel="Naozaj zmazať?"
                  className="ml-auto"
                  disabled={remove.isPending}
                  onConfirm={() => remove.run({ id: asset.id })}
                />
              )}
            </div>
          </>
        )}
      </GlassSheetContent>
    </GlassSheet>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="tabular-nums text-text-primary">{children}</dd>
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex w-fit flex-wrap rounded-glass-sm bg-[var(--glass-subtle-bg)] p-0.5">
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn(
            "min-h-8 rounded-[10px] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            value === option ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text-primary",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function DateChips({ value, onChange, todayISO }: { value: string; onChange: (date: string) => void; todayISO: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {[
        { value: todayISO, text: "Dnes" },
        { value: addDaysISO(todayISO, -1), text: "Včera" },
      ].map((option) => (
        <button
          key={option.text}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            "min-h-9 rounded-glass-sm px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            value === option.value
              ? "bg-[var(--glass-strong-bg)] text-text-primary underline decoration-accent decoration-2 underline-offset-[6px]"
              : "text-text-secondary hover:text-text-primary",
          )}
        >
          {option.text}
        </button>
      ))}
      <GlassInput
        type="date"
        aria-label="Dátum"
        value={value}
        max={todayISO}
        onChange={(event) => event.target.value && onChange(event.target.value)}
        className="min-h-9 w-auto [color-scheme:dark]"
      />
    </div>
  );
}

function AccountSelect({
  accounts,
  value,
  onChange,
  label,
  className,
}: {
  accounts: InvestmentAccountOption[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  className?: string;
}) {
  return (
    <GlassSelect value={value} onValueChange={onChange}>
      <GlassSelectTrigger aria-label={label} className={className}>
        <GlassSelectValue placeholder="Vyber účet" />
      </GlassSelectTrigger>
      <GlassSelectContent level="solid">
        {accounts.map((account) => (
          <GlassSelectItem key={account.id} value={account.id}>
            {account.name}
          </GlassSelectItem>
        ))}
      </GlassSelectContent>
    </GlassSelect>
  );
}

function AccountOption({
  checked,
  onCheckedChange,
  accountId,
  onAccountChange,
  accounts,
  label,
  hint,
}: {
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  accountId: string;
  onAccountChange: (id: string) => void;
  accounts: InvestmentAccountOption[];
  label: string;
  hint: string;
}) {
  if (accounts.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 rounded-glass-sm bg-white/5 p-3">
      <label className="flex items-start gap-2.5 text-sm text-text-primary">
        <GlassCheckbox checked={checked} onCheckedChange={(value) => onCheckedChange(value === true)} />
        <span>
          {label}
          <span className="block text-xs text-text-muted">{hint}</span>
        </span>
      </label>
      {checked && (
        <AccountSelect accounts={accounts} value={accountId} onChange={onAccountChange} label="Účet" className="ml-8 w-auto" />
      )}
    </div>
  );
}

function FormFooter({ pending, submitLabel, onClose, error }: { pending: boolean; submitLabel: string; onClose: () => void; error: string | null }) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <GlassButton type="button" variant="secondary" onClick={onClose}>
          Zrušiť
        </GlassButton>
        <GlassButton type="submit" disabled={pending}>
          {pending ? "Ukladám…" : submitLabel}
        </GlassButton>
      </div>
    </>
  );
}

/** Exported for the plan page (F6 A8): opened on a missing item with the asset chosen and the gap as a hint. */
export function TradeForm({
  open,
  assets,
  accounts,
  initialAssetId,
  planHint,
  todayISO,
  onClose,
}: {
  open: boolean;
  assets: AssetView[];
  accounts: InvestmentAccountOption[];
  initialAssetId: string | null;
  /** "Podľa plánu chýba 100,00 €" — pieces depend on the price, so only the gap is shown. */
  planHint?: string;
  todayISO: string;
  onClose: () => void;
}) {
  const ids = useId();
  const [type, setType] = useState<"buy" | "sell" | "dividend" | "fee">("buy");
  const [assetId, setAssetId] = useState(initialAssetId ?? assets[0]?.id ?? "");
  const asset = assets.find((a) => a.id === assetId) ?? null;
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [amount, setAmount] = useState("");
  const [fee, setFee] = useState("");
  const [eurOverride, setEurOverride] = useState("");
  const [date, setDate] = useState(todayISO);
  const [withAccount, setWithAccount] = useState(Boolean(asset?.accountId));
  const [accountId, setAccountId] = useState(asset?.accountId ?? accounts[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const pieces = type === "buy" || type === "sell";
  const q = parseDecimal(quantity);
  const unit = parseDecimal(price);
  const total = pieces ? (q !== null && unit !== null && q > 0n && unit > 0n ? mulToCents(q, unit) : null) : parseEurInputToCents(amount);
  const foreign = asset !== null && asset.currency !== "EUR";
  const held = asset ? parseDecimal(asset.quantityExact) : null;
  const moneyIn = type === "sell" || type === "dividend";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!asset) return;
    if (pieces && (q === null || q <= 0n || unit === null || unit <= 0n)) {
      setError("Vyplň kusy a cenu za kus.");
      return;
    }
    // The server checks against what's held at the trade's date; this catches the obvious case first.
    if (type === "sell" && q !== null && held !== null && q > held) {
      setError(`Držíš len ${asset.quantity} ks.`);
      return;
    }
    if (total === null || total <= 0) {
      setError("Zadaj sumu.");
      return;
    }
    const feeCents = fee.trim() ? parseEurInputToCents(fee) : 0;
    if (feeCents === null || feeCents < 0) {
      setError("Poplatok nie je číslo.");
      return;
    }
    const eurCents = foreign && eurOverride.trim() ? parseEurInputToCents(eurOverride) : undefined;
    if (eurCents === null) {
      setError("Suma v EUR nie je číslo.");
      return;
    }
    setPending(true);
    const result = await addTrade({
      assetId: asset.id,
      type,
      date,
      quantity: pieces ? quantity : undefined,
      unitPrice: pieces ? price : undefined,
      amountCents: pieces ? undefined : total,
      feeCents,
      amountEurCents: eurCents,
      accountId: withAccount && accountId ? accountId : undefined,
    });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onClose();
  }

  return (
    <ResponsiveFormOverlay
      open={open}
      onClose={onClose}
      title="Nový obchod"
      description={planHint ?? "Nákup, predaj, dividenda alebo poplatok."}
    >
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <Segmented
          label="Typ"
          value={type}
          onChange={(value) => {
            setType(value);
            setError(null);
          }}
          options={[
            ["buy", "Nákup"],
            ["sell", "Predaj"],
            ["dividend", "Dividenda"],
            ["fee", "Poplatok"],
          ]}
        />
        <GlassSelect
          value={assetId}
          onValueChange={(id) => {
            setAssetId(id);
            const next = assets.find((a) => a.id === id);
            if (next?.accountId) setAccountId(next.accountId);
            setWithAccount(Boolean(next?.accountId));
            setError(null);
          }}
        >
          <GlassSelectTrigger aria-label="Aktívum">
            <GlassSelectValue />
          </GlassSelectTrigger>
          <GlassSelectContent level="solid">
            {assets.map((a) => (
              <GlassSelectItem key={a.id} value={a.id}>
                {a.symbol} · {a.name}
              </GlassSelectItem>
            ))}
          </GlassSelectContent>
        </GlassSelect>

        {pieces ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Kusy" htmlFor={`${ids}-qty`}>
              <GlassInput
                id={`${ids}-qty`}
                autoFocus
                inputMode="decimal"
                placeholder="napr. 0,5"
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  setError(null);
                }}
              />
            </Field>
            <Field label={`Cena za kus (${asset?.currency ?? "EUR"})`} htmlFor={`${ids}-price`}>
              <GlassInput id={`${ids}-price`} inputMode="decimal" placeholder="0,00" value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
          </div>
        ) : (
          <Field label={`Suma (${asset?.currency ?? "EUR"})`} htmlFor={`${ids}-amount`}>
            <GlassInput id={`${ids}-amount`} autoFocus inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
        )}

        {type === "sell" && asset && <p className="text-xs text-text-muted">Držíš {asset.quantity} ks.</p>}
        {pieces && total !== null && asset && (
          <p className="text-sm tabular-nums text-text-secondary">
            Spolu {formatMoney(asset.currency, total)}
            {foreign && !eurOverride && <span className="text-text-muted"> · v EUR kurzom ECB k {formatIsoDate(date)}</span>}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3">
          {type !== "fee" && (
            <Field label={`Poplatok (${asset?.currency ?? "EUR"}, voliteľné)`} htmlFor={`${ids}-fee`}>
              <GlassInput id={`${ids}-fee`} inputMode="decimal" placeholder="0,00" value={fee} onChange={(e) => setFee(e.target.value)} />
            </Field>
          )}
          {foreign && (
            <Field label="V EUR (namiesto kurzu ECB)" htmlFor={`${ids}-eur`}>
              <GlassInput
                id={`${ids}-eur`}
                inputMode="decimal"
                placeholder="voliteľné"
                value={eurOverride}
                onChange={(e) => setEurOverride(e.target.value)}
              />
            </Field>
          )}
        </div>

        <DateChips value={date} onChange={setDate} todayISO={todayISO} />

        <AccountOption
          checked={withAccount}
          onCheckedChange={setWithAccount}
          accountId={accountId}
          onAccountChange={setAccountId}
          accounts={accounts}
          label={moneyIn ? "Pripísať na účet" : "Odpísať z účtu"}
          hint={`Hotovosť u brokera sa tak zhoduje s appkou. ${ACCOUNT_HINT}`}
        />

        <FormFooter pending={pending} submitLabel="Zapísať" onClose={onClose} error={error} />
      </form>
    </ResponsiveFormOverlay>
  );
}

/** Exported for the plan page (F6 A8), which opens a contribution prefilled with what the month is missing. */
export function ManagedForm({
  asset,
  mode,
  initialAmountCents,
  accounts,
  todayISO,
  onClose,
}: {
  asset: AssetView | null;
  mode: "contribution" | "withdrawal" | "snapshot";
  initialAmountCents?: number;
  accounts: InvestmentAccountOption[];
  todayISO: string;
  onClose: () => void;
}) {
  const ids = useId();
  const [amount, setAmount] = useState(initialAmountCents ? formatCentsForInput(initialAmountCents) : "");
  const [date, setDate] = useState(todayISO);
  const [withAccount, setWithAccount] = useState(Boolean(asset?.accountId));
  const [accountId, setAccountId] = useState(asset?.accountId ?? accounts[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const snapshot = mode === "snapshot";

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseEurInputToCents(amount);
    if (!asset || cents === null || cents <= 0) {
      setError("Zadaj sumu.");
      return;
    }
    setPending(true);
    const result = snapshot
      ? await setPrice({ assetId: asset.id, date, price: decimalToString(decimalFromCents(cents)) })
      : await addTrade({
          assetId: asset.id,
          type: mode,
          date,
          amountCents: cents,
          accountId: withAccount && accountId ? accountId : undefined,
        });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onClose();
  }

  const title = snapshot ? "Aktualizovať hodnotu" : mode === "contribution" ? "Vklad" : "Výber";
  return (
    <ResponsiveFormOverlay
      open={asset !== null}
      onClose={onClose}
      title={`${title} — ${asset?.name ?? ""}`}
      description={snapshot ? `Celková hodnota, ako ju ukazuje ${asset?.broker ?? "správca"}.` : "Peniaze do portfólia alebo z neho."}
    >
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <Field label={snapshot ? "Hodnota portfólia" : "Suma"} htmlFor={`${ids}-amount`}>
          <GlassInput
            id={`${ids}-amount`}
            autoFocus
            inputMode="decimal"
            placeholder="0,00"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError(null);
            }}
            className="h-12 font-display text-xl tabular-nums"
          />
        </Field>
        <DateChips value={date} onChange={setDate} todayISO={todayISO} />
        {!snapshot && (
          <AccountOption
            checked={withAccount}
            onCheckedChange={setWithAccount}
            accountId={accountId}
            onAccountChange={setAccountId}
            accounts={accounts}
            label={mode === "contribution" ? "Odpísať z účtu" : "Pripísať na účet"}
            hint={ACCOUNT_HINT}
          />
        )}
        <FormFooter pending={pending} submitLabel="Zapísať" onClose={onClose} error={error} />
      </form>
    </ResponsiveFormOverlay>
  );
}

function PriceForm({ asset, todayISO, onClose }: { asset: AssetView | null; todayISO: string; onClose: () => void }) {
  const ids = useId();
  const [price, setPriceText] = useState("");
  const [date, setDate] = useState(todayISO);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = parseDecimal(price);
    if (!asset || value === null || value <= 0n) {
      setError("Zadaj cenu za kus.");
      return;
    }
    setPending(true);
    const result = await setPrice({ assetId: asset.id, date, price });
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onClose();
  }

  return (
    <ResponsiveFormOverlay
      open={asset !== null}
      onClose={onClose}
      title={`Cena — ${asset?.symbol ?? ""}`}
      description="Cena za kus k dátumu, napríklad z appky brokera."
    >
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <Field label={`Cena za kus (${asset?.currency ?? "EUR"})`} htmlFor={`${ids}-price`}>
          <GlassInput
            id={`${ids}-price`}
            autoFocus
            inputMode="decimal"
            placeholder="0,00"
            value={price}
            onChange={(e) => {
              setPriceText(e.target.value);
              setError(null);
            }}
            className="h-12 font-display text-xl tabular-nums"
          />
        </Field>
        <DateChips value={date} onChange={setDate} todayISO={todayISO} />
        <FormFooter pending={pending} submitLabel="Uložiť cenu" onClose={onClose} error={error} />
      </form>
    </ResponsiveFormOverlay>
  );
}

function AssetForm({
  open,
  asset,
  accounts,
  eodhdConfigured,
  todayISO,
  onClose,
}: {
  open: boolean;
  /** Editing: name, account and manager only — kind, symbol and currency stay. */
  asset: AssetView | null;
  accounts: InvestmentAccountOption[];
  eodhdConfigured: boolean;
  todayISO: string;
  onClose: () => void;
}) {
  const ids = useId();
  const editing = asset !== null;
  const [kind, setKind] = useState<"etf" | "stock" | "managed">(asset?.kind === "managed" ? "managed" : asset?.kind === "stock" ? "stock" : "etf");
  const [symbol, setSymbol] = useState(asset?.symbol ?? "");
  const [name, setName] = useState(asset?.name ?? "");
  const [currency, setCurrency] = useState<string>(asset?.currency ?? "EUR");
  const [automatic, setAutomatic] = useState(eodhdConfigured);
  const [providerId, setProviderId] = useState("");
  const [checked, setChecked] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const investment = accounts.filter((account) => account.type === "investment");
  const [accountId, setAccountId] = useState(asset?.accountId ?? (investment[0] ?? accounts[0])?.id ?? "");
  const [broker, setBroker] = useState(asset?.broker ?? "");
  const [openingDate, setOpeningDate] = useState(todayISO);
  const [quantity, setQuantity] = useState("");
  const [average, setAverage] = useState("");
  const [value, setValue] = useState("");
  const [invested, setInvested] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const managed = kind === "managed";

  async function check() {
    const id = (providerId || symbol).trim();
    if (!id) return;
    setChecking(true);
    const result = await checkEodhdSymbol({ providerId: id });
    setChecking(false);
    if (result.error) {
      setChecked(null);
      setError(result.error);
      return;
    }
    setError(null);
    setProviderId(id.toUpperCase());
    setChecked(`Posledná cena ${result.close!.replace(".", ",")} k ${formatIsoDate(result.date!)}`);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!accountId) {
      setError(managed ? "Vyber účet, z ktorého vkladáš." : "Vyber účet brokera.");
      return;
    }
    setPending(true);
    let result: { error: string | null };
    if (asset) {
      result = await updateAsset({ id: asset.id, name, accountId, broker: broker.trim() || undefined });
    } else {
      const valueCents = value.trim() ? parseEurInputToCents(value) : undefined;
      const investedCents = invested.trim() ? parseEurInputToCents(invested) : undefined;
      if (valueCents === null || investedCents === null) {
        setPending(false);
        setError("Suma nie je číslo.");
        return;
      }
      result = await createAsset({
        kind,
        name: name.trim(),
        symbol: managed ? undefined : symbol.trim(),
        currency: managed ? "EUR" : currency,
        priceProvider: !managed && automatic ? "eodhd" : "manual",
        providerId: !managed && automatic ? (providerId || symbol).trim() : undefined,
        accountId,
        broker: managed ? broker.trim() || undefined : undefined,
        opening: {
          date: openingDate,
          quantity: !managed && quantity.trim() ? quantity : undefined,
          averagePrice: !managed && average.trim() ? average : undefined,
          valueCents: managed ? valueCents : undefined,
          investedCents: managed ? investedCents : undefined,
        },
      });
    }
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onClose();
  }

  return (
    <ResponsiveFormOverlay
      open={open}
      onClose={onClose}
      title={editing ? `Upraviť — ${asset.symbol}` : "Nové aktívum"}
      description={editing ? "Názov a účet." : "ETF, akcia alebo spravované portfólio (Portu)."}
    >
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        {!editing && (
          <Segmented
            label="Druh"
            value={kind}
            onChange={(next) => {
              setKind(next);
              setError(null);
            }}
            options={[
              ["etf", "ETF"],
              ["stock", "Akcia"],
              ["managed", "Spravované"],
            ]}
          />
        )}

        {!editing && !managed && (
          <div className="grid grid-cols-[1fr_auto] gap-3">
            <Field label="Symbol" htmlFor={`${ids}-symbol`}>
              <GlassInput
                id={`${ids}-symbol`}
                autoFocus
                autoComplete="off"
                placeholder="VWCE"
                maxLength={30}
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value);
                  setChecked(null);
                }}
              />
            </Field>
            <Field label="Mena" htmlFor={`${ids}-currency`}>
              <GlassSelect value={currency} onValueChange={setCurrency}>
                <GlassSelectTrigger id={`${ids}-currency`} className="w-24">
                  <GlassSelectValue />
                </GlassSelectTrigger>
                <GlassSelectContent level="solid">
                  {CURRENCIES.map((option) => (
                    <GlassSelectItem key={option} value={option}>
                      {option}
                    </GlassSelectItem>
                  ))}
                </GlassSelectContent>
              </GlassSelect>
            </Field>
          </div>
        )}

        <Field label="Názov" htmlFor={`${ids}-name`}>
          <GlassInput
            id={`${ids}-name`}
            autoFocus={editing || managed}
            placeholder={managed ? "Portu — dynamické" : "Vanguard FTSE All-World"}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        {managed && (
          <Field label="Správca (voliteľné)" htmlFor={`${ids}-broker`}>
            <GlassInput id={`${ids}-broker`} placeholder="Portu" maxLength={40} value={broker} onChange={(e) => setBroker(e.target.value)} />
          </Field>
        )}

        <Field label={managed ? "Vklady z účtu" : "Broker (účet)"} htmlFor={`${ids}-account`}>
          {accounts.length === 0 ? (
            <p className="text-sm text-text-muted">Najprv si pridaj účet (napr. XTB ako investičný účet) v Účtoch.</p>
          ) : (
            <AccountSelect accounts={accounts} value={accountId} onChange={setAccountId} label={managed ? "Vklady z účtu" : "Broker (účet)"} />
          )}
          {!managed && <p className="text-xs text-text-muted">Ten istý účet sa ponúkne pri „Odpísať z účtu“.</p>}
        </Field>

        {!editing && !managed && (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2.5 text-sm text-text-secondary">
              <GlassCheckbox
                checked={automatic}
                disabled={!eodhdConfigured}
                onCheckedChange={(next) => setAutomatic(next === true)}
              />
              {eodhdConfigured ? "Ceny automaticky z EODHD" : "Ceny automaticky z EODHD (zapne sa s kľúčom)"}
            </label>
            {automatic && eodhdConfigured && (
              <div className="ml-8 flex flex-col gap-1">
                <div className="flex gap-2">
                  <GlassInput
                    aria-label="Symbol pre EODHD"
                    placeholder={symbol ? `${symbol.toUpperCase()}.XETRA` : "VWCE.XETRA"}
                    value={providerId}
                    onChange={(e) => {
                      setProviderId(e.target.value);
                      setChecked(null);
                    }}
                  />
                  <GlassButton type="button" variant="secondary" disabled={checking} onClick={check}>
                    Overiť
                  </GlassButton>
                </div>
                <p className="text-xs text-text-muted">{checked ?? "Tvar SYMBOL.BURZA — XETRA, LSE, US…"}</p>
              </div>
            )}
          </div>
        )}

        {!editing && (
          <fieldset className="flex flex-col gap-3 rounded-glass-sm bg-white/5 p-3">
            <legend className="sr-only">Čo už máš</legend>
            <p className="text-sm text-text-primary">
              Už ho vlastníš?
              <span className="block text-xs text-text-muted">
                {managed
                  ? "Hodnota a koľko si doteraz vložil — z appky správcu."
                  : "Kusy a priemerná cena z appky brokera — jeden záznam namiesto celej histórie."}
              </span>
            </p>
            <div className="grid grid-cols-2 gap-3">
              {managed ? (
                <>
                  <Field label="Hodnota" htmlFor={`${ids}-value`}>
                    <GlassInput id={`${ids}-value`} inputMode="decimal" placeholder="0,00" value={value} onChange={(e) => setValue(e.target.value)} />
                  </Field>
                  <Field label="Vložené spolu" htmlFor={`${ids}-invested`}>
                    <GlassInput
                      id={`${ids}-invested`}
                      inputMode="decimal"
                      placeholder="0,00"
                      value={invested}
                      onChange={(e) => setInvested(e.target.value)}
                    />
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Kusy" htmlFor={`${ids}-qty`}>
                    <GlassInput id={`${ids}-qty`} inputMode="decimal" placeholder="0" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                  </Field>
                  <Field label={`Priemerná cena (${currency})`} htmlFor={`${ids}-avg`}>
                    <GlassInput id={`${ids}-avg`} inputMode="decimal" placeholder="0,00" value={average} onChange={(e) => setAverage(e.target.value)} />
                  </Field>
                </>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-text-muted">Stav k dátumu — odtiaľ začína graf a vložené.</span>
              <DateChips value={openingDate} onChange={setOpeningDate} todayISO={todayISO} />
            </div>
          </fieldset>
        )}
        {!editing && <p className="text-xs text-text-muted">Krypto sa zapne, keď pribudne kľúč CoinGecko.</p>}

        <FormFooter pending={pending} submitLabel={editing ? "Uložiť zmeny" : "Pridať aktívum"} onClose={onClose} error={error} />
      </form>
    </ResponsiveFormOverlay>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-sm text-text-secondary">
        {label}
      </label>
      {children}
    </div>
  );
}
