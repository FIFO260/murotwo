"use client";

import { AlertTriangle, Check, ChevronLeft, ChevronRight, Pencil, PiggyBank, Plus, Target, TrendingUp, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ChartTooltip } from "@/components/finance/charts/ChartTooltip";
import {
  ManagedForm,
  TradeForm,
  type InvestmentAccountOption,
} from "@/components/finance/investments/InvestmentsPageContent";
import { ResponsiveFormOverlay } from "@/components/finance/ResponsiveFormOverlay";
import { ContributionForm, type SavingsAccountOption } from "@/components/finance/savings/SavingsPageContent";
import {
  EmptyState,
  GlassButton,
  GlassCard,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
  ProgressBar,
} from "@/components/glass";
import { nextMonthISO, previousMonthISO } from "@/lib/dates";
import {
  DEFAULT_INVESTMENT_RETURN_BP,
  DEFAULT_SAVINGS_RETURN_BP,
  projectPlan,
  SCENARIO_SPREAD_BP,
  splitByBasisPoints,
} from "@/lib/finance/calc/plan";
import type { AssetView } from "@/lib/finance/investments/queries";
import { savePlan } from "@/lib/finance/plan/actions";
import type { PlanData, PlanRow } from "@/lib/finance/plan/queries";
import type { SavingsGoalView } from "@/lib/finance/savings/queries";
import { formatMonthLabel } from "@/lib/format";
import { formatEurCents, parseEurInputToCents } from "@/lib/money";
import { cn } from "@/lib/utils";

// F6 A8 — the savings and investment plan per the approved shape (the owner,
// 25. 11. 2026): one active plan, this month's checklist first, a projection
// per item at its own expected return. Missing items open the existing forms.

const HORIZONS = [10, 20, 30] as const;

/** Projections in whole euros — cents would pretend a precision a 20-year guess doesn't have. */
function formatEurRounded(cents: number) {
  return new Intl.NumberFormat("sk-SK", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(cents / 100);
}

/** Basis points as a percent for display and inputs ("60", "2,5"). */
function bpToText(bp: number) {
  return (bp / 100).toLocaleString("sk-SK", { maximumFractionDigits: 2 }).replace(/\s/g, "");
}

/** "60" / "2,5" → basis points — the same two-decimal parsing as money (60,00 → 6000). */
function textToBp(text: string): number | null {
  return parseEurInputToCents(text);
}

function nearestHorizon(years: number): (typeof HORIZONS)[number] {
  return HORIZONS.reduce((best, option) => (Math.abs(option - years) < Math.abs(best - years) ? option : best), HORIZONS[1]);
}

type Action = { session: number; key: string; missingCents: number };

export function PlanPageContent({
  data,
  monthISO,
  currentMonthISO,
  assets,
  savingsGoals,
  investmentAccounts,
  savingsAccounts,
  todayISO,
}: {
  data: PlanData;
  monthISO: string;
  currentMonthISO: string;
  assets: AssetView[];
  savingsGoals: SavingsGoalView[];
  investmentAccounts: InvestmentAccountOption[];
  savingsAccounts: SavingsAccountOption[];
  todayISO: string;
}) {
  const router = useRouter();
  const [horizon, setHorizon] = useState<(typeof HORIZONS)[number]>(nearestHorizon(data.plan?.horizonYears ?? 20));
  const [editing, setEditing] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const { plan, rows, totalBp } = data;

  const form = (
    <PlanForm
      key={`plan-${editing}`}
      open={editing > 0}
      data={data}
      horizonYears={horizon}
      onClose={() => setEditing(0)}
    />
  );

  if (!plan) {
    return (
      <>
        <EmptyState
          icon={Target}
          title="Zatiaľ bez plánu"
          description="Koľko mesačne odkladáš a kam: investície aj sporiace ciele. Každý mesiac potom uvidíš, čo už sedí."
          action={
            <GlassButton onClick={() => setEditing((n) => n + 1)} disabled={data.targets.length === 0}>
              <Plus className="size-4" aria-hidden />
              Vytvoriť plán
            </GlassButton>
          }
        />
        {data.targets.length === 0 && (
          <p className="text-center text-sm text-text-muted">Najprv si pridaj aktívum v Investíciách alebo cieľ v Sporení.</p>
        )}
        {form}
      </>
    );
  }

  const done = rows.filter((row) => row.status.done).length;
  const actualTotal = rows.reduce((sum, row) => sum + Math.max(0, row.status.actualCents), 0);
  const planned = splitByBasisPoints(plan.monthlyCents, rows.map((row) => row.percentBp));
  const projection = projectPlan(
    rows.map((row, index) => ({ monthlyCents: planned[index], annualReturnBp: row.expectedReturnBp })),
    horizon * 12,
  );
  const last = projection.at(-1);
  const startYear = Number(currentMonthISO.slice(0, 4));
  const weightedReturn = totalBp === 0 ? 0 : rows.reduce((sum, row) => sum + row.expectedReturnBp * row.percentBp, 0) / totalBp;
  const goTo = (month: string) => router.push(month === currentMonthISO ? "/financie/plan" : `/financie/plan?mesiac=${month.slice(0, 7)}`);

  const actionAsset = action?.key.startsWith("asset:") ? (assets.find((asset) => `asset:${asset.id}` === action.key) ?? null) : null;
  const actionGoal = action?.key.startsWith("goal:")
    ? (savingsGoals.find((goal) => `goal:${goal.id}` === action.key) ?? null)
    : null;

  return (
    <div className="flex flex-col gap-4">
      <GlassCard className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-text-secondary">Mesačne odkladáš</p>
            <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">{formatEurCents(plan.monthlyCents)}</p>
            <p className="mt-1 text-sm text-text-muted">
              {rows.map((row, index) => (
                <span key={row.target.key} className="whitespace-nowrap">
                  {index > 0 && " · "}
                  {row.target.label.split(" · ")[0]} {bpToText(row.percentBp)} %
                </span>
              ))}
            </p>
          </div>
          <GlassButton variant="secondary" onClick={() => setEditing((n) => n + 1)}>
            <Pencil className="size-4" aria-hidden />
            Upraviť plán
          </GlassButton>
        </div>

        {totalBp !== 10000 && (
          <p role="status" className="flex items-start gap-2 rounded-glass-sm bg-white/5 p-3 text-sm text-text-secondary">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <span>
              {rows.length === 0 ? "Plán nemá žiadnu položku" : `Plán má len ${bpToText(totalBp)} %`} —{" "}
              <button
                type="button"
                onClick={() => setEditing((n) => n + 1)}
                className="rounded-sm text-text-primary underline decoration-accent underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                uprav ho
              </button>
              .
            </span>
          </p>
        )}

        {rows.length > 0 && (
          <>
            <div className="flex flex-col gap-1 border-t border-white/5 pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
              <div className="flex items-center gap-1">
                <GlassButton variant="icon" aria-label="Predchádzajúci mesiac" onClick={() => goTo(previousMonthISO(monthISO))}>
                  <ChevronLeft className="size-4" />
                </GlassButton>
                <h2 className="min-w-32 text-center text-sm font-medium text-text-primary">{formatMonthLabel(monthISO)}</h2>
                <GlassButton
                  variant="icon"
                  aria-label="Nasledujúci mesiac"
                  disabled={monthISO >= currentMonthISO}
                  onClick={() => goTo(nextMonthISO(monthISO))}
                >
                  <ChevronRight className="size-4" />
                </GlassButton>
              </div>
              <p className="px-1 text-sm tabular-nums text-text-secondary">
                {done === rows.length ? "Všetko splnené" : `Splnené ${done} z ${rows.length}`} · {formatEurCents(actualTotal)} z{" "}
                {formatEurCents(plan.monthlyCents)}
              </p>
            </div>

            <ul className="flex flex-col">
              {rows.map((row) => (
                <ChecklistRow
                  key={row.target.key}
                  row={row}
                  actionable={monthISO === currentMonthISO && row.target.label !== "Archivované"}
                  onAction={() => setAction({ session: Date.now(), key: row.target.key, missingCents: row.status.missingCents })}
                />
              ))}
            </ul>
            <p className="text-xs text-text-muted">
              Ráta sa, čo naozaj prišlo: nákupy s poplatkom (bez predajov), vklady do spravovaných portfólií a vklady do sporiacich
              cieľov mínus výbery.
            </p>
          </>
        )}
      </GlassCard>

      {last && rows.length > 0 && (
        <GlassCard className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium text-text-secondary">Kam ťa plán dovedie</h2>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-text-primary">
                {formatEurRounded(last.expectedCents)}
              </p>
              <p className="text-sm text-text-muted">
                o {horizon} rokov ({startYear + horizon}) · vložíš {formatEurRounded(last.investedCents)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-text-muted">
                Pesimisticky {formatEurRounded(last.pessimisticCents)} · optimisticky {formatEurRounded(last.optimisticCents)}
              </p>
            </div>
            <div role="group" aria-label="Horizont" className="flex rounded-glass-sm bg-[var(--glass-subtle-bg)] p-0.5">
              {HORIZONS.map((years) => (
                <button
                  key={years}
                  type="button"
                  aria-pressed={horizon === years}
                  onClick={() => setHorizon(years)}
                  className={cn(
                    "min-h-8 rounded-[10px] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    horizon === years ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text-primary",
                  )}
                >
                  {years} r.
                </button>
              ))}
            </div>
          </div>
          <ProjectionChart points={projection} startYear={startYear} />
          <p className="text-xs text-text-muted">
            Orientačná projekcia, nie finančné poradenstvo. Každá položka rastie svojím očakávaným výnosom (vážený priemer{" "}
            {bpToText(Math.round(weightedReturn))} % p. a.), pesimisticky a optimisticky ∓{SCENARIO_SPREAD_BP / 100} p. b. Bez
            daní, poplatkov a inflácie.
          </p>
        </GlassCard>
      )}

      {form}

      <TradeForm
        key={action && actionAsset && actionAsset.kind !== "managed" ? `trade-${action.session}` : "trade-closed"}
        open={Boolean(action && actionAsset && actionAsset.kind !== "managed")}
        assets={assets.filter((asset) => asset.kind !== "managed")}
        accounts={investmentAccounts}
        initialAssetId={actionAsset?.id ?? null}
        planHint={action ? `Podľa plánu tento mesiac chýba ${formatEurCents(action.missingCents)}.` : undefined}
        todayISO={todayISO}
        onClose={() => setAction(null)}
      />
      <ManagedForm
        key={action && actionAsset?.kind === "managed" ? `managed-${action.session}` : "managed-closed"}
        asset={action && actionAsset?.kind === "managed" ? actionAsset : null}
        mode="contribution"
        initialAmountCents={action?.missingCents}
        accounts={investmentAccounts}
        todayISO={todayISO}
        onClose={() => setAction(null)}
      />
      <ContributionForm
        key={action && actionGoal ? `goal-${action.session}` : "goal-closed"}
        goal={actionGoal}
        initialWithdraw={false}
        initialAmountCents={action?.missingCents}
        accounts={savingsAccounts}
        todayISO={todayISO}
        onClose={() => setAction(null)}
      />
    </div>
  );
}

function ChecklistRow({ row, actionable, onAction }: { row: PlanRow; actionable: boolean; onAction: () => void }) {
  const { target, status } = row;
  const label = target.kind === "goal" || target.managed ? "Vklad" : "Zapísať";
  return (
    <li className="flex items-center gap-3 border-t border-white/5 py-2.5 first:border-t-0">
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full",
          status.done ? "bg-positive/15 text-positive" : "bg-white/5 text-text-muted",
        )}
        aria-hidden
      >
        {status.done ? (
          <Check className="size-4" />
        ) : target.kind === "goal" ? (
          <PiggyBank className="size-4" />
        ) : (
          <TrendingUp className="size-4" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm text-text-primary">{target.label}</span>
          <span className="shrink-0 text-sm tabular-nums text-text-primary">
            {formatEurCents(status.actualCents)}
            <span className="text-text-muted"> / {formatEurCents(status.plannedCents)}</span>
          </span>
        </div>
        <div className="mt-1.5 flex items-center gap-3">
          <ProgressBar
            value={status.plannedCents === 0 ? 100 : (Math.max(0, status.actualCents) / status.plannedCents) * 100}
            tone={status.done ? "positive" : "accent"}
            label={`${target.label}: ${formatEurCents(status.actualCents)} z ${formatEurCents(status.plannedCents)}`}
            className="flex-1"
          />
          <span className={cn("shrink-0 text-xs tabular-nums", status.done ? "text-positive" : "text-text-muted")}>
            {status.done ? "splnené" : `chýba ${formatEurCents(status.missingCents)}`}
          </span>
          {!status.done && actionable && (
            <GlassButton
              variant="secondary"
              className="min-h-8 shrink-0 px-3 py-1 text-xs"
              aria-label={`${label} — ${target.label}`}
              onClick={onAction}
            >
              {label}
            </GlassButton>
          )}
        </div>
      </div>
    </li>
  );
}

function ProjectionChart({ points, startYear }: { points: ReturnType<typeof projectPlan>; startYear: number }) {
  const gradientId = useId();
  const data = points
    .filter((point) => point.month % 12 === 0)
    .map((point) => ({
      label: String(startYear + point.month / 12),
      Vložené: point.investedCents,
      Pesimisticky: point.pessimisticCents,
      Očakávané: point.expectedCents,
      Optimisticky: point.optimisticCents,
    }));
  return (
    <figure aria-label="Projekcia plánu: vložené a tri scenáre" className="-mx-2">
      <ResponsiveContainer width="100%" height={220}>
        <ComposedChart data={data}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-subtle-bg)" vertical={false} />
          <XAxis dataKey="label" stroke="var(--text-muted)" tickLine={false} axisLine={false} fontSize={12} minTickGap={24} />
          <YAxis hide />
          <Tooltip content={<ChartTooltip />} />
          <Line type="monotone" dataKey="Optimisticky" stroke="var(--text-secondary)" strokeWidth={1} dot={false} />
          <Area type="monotone" dataKey="Očakávané" stroke="var(--accent)" fill={`url(#${gradientId})`} strokeWidth={2} />
          <Line type="monotone" dataKey="Pesimisticky" stroke="var(--text-secondary)" strokeWidth={1} dot={false} />
          <Line type="monotone" dataKey="Vložené" stroke="var(--text-muted)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 px-2 text-xs text-text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-accent" aria-hidden /> Očakávané
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-px w-4 bg-text-secondary" aria-hidden /> Pesimisticky / optimisticky
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t border-dashed border-text-muted" aria-hidden /> Vložené
        </span>
      </figcaption>
    </figure>
  );
}

type FormRow = { key: string; percent: string; returnPercent: string };

function PlanForm({
  open,
  data,
  horizonYears,
  onClose,
}: {
  open: boolean;
  data: PlanData;
  horizonYears: number;
  onClose: () => void;
}) {
  const ids = useId();
  const defaultAssetReturn = data.plan?.defaultReturnBp ?? DEFAULT_INVESTMENT_RETURN_BP;
  const defaultReturn = (key: string) => (key.startsWith("goal:") ? DEFAULT_SAVINGS_RETURN_BP : defaultAssetReturn);
  const selectable = data.targets;
  // Cents and basis points share the two-decimal scale, so the same text helper fits the amount.
  const [amount, setAmount] = useState(data.plan ? bpToText(data.plan.monthlyCents) : "");
  const [rows, setRows] = useState<FormRow[]>(() =>
    data.rows.length > 0
      ? data.rows
          .filter((row) => selectable.some((target) => target.key === row.target.key))
          .map((row) => ({ key: row.target.key, percent: bpToText(row.percentBp), returnPercent: bpToText(row.expectedReturnBp) }))
      : selectable[0]
        ? [{ key: selectable[0].key, percent: "100", returnPercent: bpToText(defaultReturn(selectable[0].key)) }]
        : [],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sumBp = rows.reduce((sum, row) => sum + (textToBp(row.percent) ?? 0), 0);
  const used = new Set(rows.map((row) => row.key));
  const free = selectable.filter((target) => !used.has(target.key));

  function update(index: number, change: Partial<FormRow>) {
    setRows((all) => all.map((row, i) => (i === index ? { ...row, ...change } : row)));
    setError(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseEurInputToCents(amount);
    if (cents === null || cents <= 0) {
      setError("Zadaj mesačnú sumu.");
      return;
    }
    if (sumBp !== 10000) {
      setError(`Spolu musí byť 100 % — teraz ${bpToText(sumBp)} %.`);
      return;
    }
    const allocations = rows.map((row) => {
      const [kind, id] = row.key.split(":");
      return {
        assetId: kind === "asset" ? id : undefined,
        savingsGoalId: kind === "goal" ? id : undefined,
        percentBp: textToBp(row.percent) ?? 0,
        expectedReturnBp: textToBp(row.returnPercent) ?? -1,
      };
    });
    if (allocations.some((allocation) => allocation.expectedReturnBp < 0)) {
      setError("Zadaj očakávaný výnos každej položky.");
      return;
    }
    setPending(true);
    const result = await savePlan({ monthlyCents: cents, horizonYears, allocations });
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
      title={data.plan ? "Upraviť plán" : "Nový plán"}
      description="Mesačná suma a jej rozdelenie."
    >
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <Field label="Mesačne" htmlFor={`${ids}-amount`}>
          <GlassInput
            id={`${ids}-amount`}
            autoFocus
            inputMode="decimal"
            placeholder="500"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              setError(null);
            }}
            className="h-12 font-display text-xl tabular-nums"
          />
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 flex w-full items-baseline justify-between text-sm text-text-secondary">
            Rozdelenie
            <span className={cn("tabular-nums", sumBp === 10000 ? "text-positive" : "text-warning")}>spolu {bpToText(sumBp)} %</span>
          </legend>
          <div className="grid grid-cols-[1fr_4.5rem_4.5rem_2.25rem] items-end gap-2 text-xs text-text-muted">
            <span>Kam</span>
            <span>Podiel %</span>
            <span>Výnos % p. a.</span>
            <span />
          </div>
          {rows.map((row, index) => {
            const target = selectable.find((option) => option.key === row.key)!;
            return (
              <div key={row.key} className="grid grid-cols-[1fr_4.5rem_4.5rem_2.25rem] items-center gap-2">
                <GlassSelect
                  value={row.key}
                  onValueChange={(key) => update(index, { key, returnPercent: bpToText(defaultReturn(key)) })}
                >
                  <GlassSelectTrigger aria-label={`Kam — riadok ${index + 1}`} className="min-w-0 [&>span]:truncate [&>span]:text-left">
                    <GlassSelectValue />
                  </GlassSelectTrigger>
                  <GlassSelectContent level="solid">
                    {[target, ...free].map((option) => (
                      <GlassSelectItem key={option.key} value={option.key}>
                        {option.label}
                        {option.kind === "goal" ? " (sporenie)" : ""}
                      </GlassSelectItem>
                    ))}
                  </GlassSelectContent>
                </GlassSelect>
                <GlassInput
                  aria-label={`Podiel — ${target.label}`}
                  inputMode="decimal"
                  value={row.percent}
                  onChange={(event) => update(index, { percent: event.target.value })}
                  className="px-2 text-right tabular-nums"
                />
                <GlassInput
                  aria-label={`Očakávaný výnos — ${target.label}`}
                  inputMode="decimal"
                  value={row.returnPercent}
                  onChange={(event) => update(index, { returnPercent: event.target.value })}
                  className="px-2 text-right tabular-nums"
                />
                <GlassButton
                  type="button"
                  variant="icon"
                  aria-label={`Odobrať — ${target.label}`}
                  disabled={rows.length === 1}
                  onClick={() => setRows((all) => all.filter((_, i) => i !== index))}
                >
                  <X className="size-4" />
                </GlassButton>
              </div>
            );
          })}
          {free.length > 0 && (
            <GlassButton
              type="button"
              variant="ghost"
              className="w-fit"
              onClick={() =>
                setRows((all) => [...all, { key: free[0].key, percent: "0", returnPercent: bpToText(defaultReturn(free[0].key)) }])
              }
            >
              <Plus className="size-4" aria-hidden />
              Pridať položku
            </GlassButton>
          )}
          <p className="text-xs text-text-muted">
            Investície aj sporiace ciele. Výnos je tvoj odhad — predvolene {bpToText(defaultAssetReturn)} % pri investíciách,{" "}
            {bpToText(DEFAULT_SAVINGS_RETURN_BP)} % pri sporení.
          </p>
        </fieldset>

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
            {pending ? "Ukladám…" : "Uložiť plán"}
          </GlassButton>
        </div>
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
