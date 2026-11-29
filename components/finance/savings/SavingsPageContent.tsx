"use client";

import { ArrowLeftRight, ChevronDown, Link2, Pencil, PiggyBank, Plus } from "lucide-react";
import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";

import { ConfirmButton } from "@/components/calendar/ConfirmButton";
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
  ProgressBar,
} from "@/components/glass";
import { GoalIcon } from "@/components/goals/GoalIcon";
import { addDaysISO } from "@/lib/dates";
import {
  monthsLeft,
  requiredMonthlyCents,
  SAVINGS_STATUS_LABELS,
  savedCents,
  savingsStatus,
  savingsStatusTone,
  type SavingsStatus,
} from "@/lib/finance/calc/savings";
import {
  addSavingsContribution,
  archiveSavingsGoal,
  createSavingsGoal,
  deleteSavingsContribution,
  deleteSavingsGoal,
  updateSavingsGoal,
} from "@/lib/finance/savings/actions";
import type { SavingsGoalView } from "@/lib/finance/savings/queries";
import { formatIsoDate } from "@/lib/format";
import { GOAL_ICON_LABELS_SK, GOAL_ICON_NAMES } from "@/lib/goals/icons";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { formatCentsForInput, formatEurCents, parseEurInputToCents } from "@/lib/money";
import { cn } from "@/lib/utils";

// F6 A5 — shape approved 24. 11. 2026: per-goal account or earmark, manual
// contributions with an optional transfer, deleting a contribution removes
// its transfer (both legs), GoalIcon picker, contribution form as a bottom
// sheet on phones.

export type SavingsAccountOption = { id: string; name: string; type: string };
export type LinkableGoal = { id: string; name: string };

const BAR_TONE: Record<ReturnType<typeof savingsStatusTone>, "positive" | "warning" | "negative" | "accent"> = {
  positive: "positive",
  warning: "warning",
  negative: "negative",
  neutral: "accent",
};

type Computed = { goal: SavingsGoalView; saved: number; status: SavingsStatus; monthly: number | null; percent: number };

function compute(goal: SavingsGoalView, todayISO: string): Computed {
  const saved = savedCents(goal.contributions);
  const status = savingsStatus({
    targetCents: goal.targetCents,
    savedCents: saved,
    startISO: goal.startISO,
    targetISO: goal.targetDate,
    todayISO,
  });
  return {
    goal,
    saved,
    status,
    monthly: requiredMonthlyCents(goal.targetCents - saved, todayISO, goal.targetDate),
    percent: Math.floor((saved / goal.targetCents) * 100),
  };
}

function monthsWord(months: number): string {
  return months === 1 ? "mesiac" : months < 5 ? "mesiace" : "mesiacov";
}

export function SavingsPageContent({
  goals,
  accounts,
  linkableGoals,
  todayISO,
}: {
  goals: SavingsGoalView[];
  accounts: SavingsAccountOption[];
  linkableGoals: LinkableGoal[];
  todayISO: string;
}) {
  const [contributeTo, setContributeTo] = useState<{ goalId: string; withdraw: boolean; session: number } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [goalForm, setGoalForm] = useState<{ goal: SavingsGoalView | null; session: number } | null>(null);
  const [showReached, setShowReached] = useState(false);
  const [session, setSession] = useState(0);

  const computed = goals.map((goal) => compute(goal, todayISO));
  const active = computed.filter((c) => c.status !== "reached");
  const reached = computed.filter((c) => c.status === "reached");
  const detail = computed.find((c) => c.goal.id === detailId) ?? null;
  const contributeGoal = goals.find((goal) => goal.id === contributeTo?.goalId) ?? null;
  const totalSaved = active.reduce((sum, c) => sum + c.saved, 0);
  const totalTarget = active.reduce((sum, c) => sum + c.goal.targetCents, 0);
  const accountName = (id: string | null) => accounts.find((account) => account.id === id)?.name;

  function openGoalForm(goal: SavingsGoalView | null) {
    setSession((value) => value + 1);
    setGoalForm({ goal, session: session + 1 });
  }

  function openContribution(goalId: string, withdraw: boolean) {
    setSession((value) => value + 1);
    setContributeTo({ goalId, withdraw, session: session + 1 });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {active.length > 0 ? (
          <p className="text-sm text-text-secondary">
            Spolu našetrené <span className="font-medium tabular-nums text-text-primary">{formatEurCents(totalSaved)}</span> z{" "}
            <span className="tabular-nums">{formatEurCents(totalTarget)}</span>
          </p>
        ) : (
          <span />
        )}
        <GlassButton onClick={() => openGoalForm(null)}>
          <Plus className="size-4" aria-hidden />
          Nový cieľ
        </GlassButton>
      </div>

      {active.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title={reached.length > 0 ? "Všetky ciele sú splnené" : "Zatiaľ žiadny sporiaci cieľ"}
          description="Rezerva, dovolenka, notebook — nastav sumu a termín a appka ti povie, koľko odkladať mesačne."
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {active.map((c) => (
            <li key={c.goal.id}>
              <GoalCard
                computed={c}
                todayISO={todayISO}
                accountName={accountName(c.goal.accountId)}
                linkedGoal={linkableGoals.find((goal) => goal.id === c.goal.goalId)?.name}
                onOpen={() => setDetailId(c.goal.id)}
                onContribute={(withdraw) => openContribution(c.goal.id, withdraw)}
              />
            </li>
          ))}
        </ul>
      )}

      {reached.length > 0 && (
        <section>
          <button
            type="button"
            aria-expanded={showReached}
            onClick={() => setShowReached((value) => !value)}
            className="flex items-center gap-1.5 rounded-glass-sm text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <ChevronDown className={cn("size-4", !showReached && "-rotate-90")} aria-hidden />
            Dosiahnuté · <span className="tabular-nums">{reached.length}</span>
          </button>
          {showReached && (
            <ul className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {reached.map((c) => (
                <li key={c.goal.id}>
                  <GoalCard
                    computed={c}
                    todayISO={todayISO}
                    accountName={accountName(c.goal.accountId)}
                    linkedGoal={linkableGoals.find((goal) => goal.id === c.goal.goalId)?.name}
                    onOpen={() => setDetailId(c.goal.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <ContributionForm
        key={contributeTo ? `contribution-${contributeTo.session}` : "contribution-closed"}
        goal={contributeGoal}
        initialWithdraw={contributeTo?.withdraw ?? false}
        accounts={accounts}
        todayISO={todayISO}
        onClose={() => setContributeTo(null)}
      />

      <GoalDetailSheet
        computed={detail}
        onClose={() => setDetailId(null)}
        onEdit={(goal) => {
          setDetailId(null);
          openGoalForm(goal);
        }}
      />

      <SavingsGoalForm
        key={goalForm ? `goal-${goalForm.session}` : "goal-closed"}
        open={goalForm !== null}
        goal={goalForm?.goal ?? null}
        accounts={accounts}
        linkableGoals={linkableGoals}
        todayISO={todayISO}
        onClose={() => setGoalForm(null)}
      />
    </div>
  );
}

function GoalCard({
  computed: { goal, saved, status, monthly, percent },
  todayISO,
  accountName,
  linkedGoal,
  onOpen,
  onContribute,
}: {
  computed: Computed;
  todayISO: string;
  accountName: string | undefined;
  linkedGoal: string | undefined;
  onOpen: () => void;
  onContribute?: (withdraw: boolean) => void;
}) {
  const tone = savingsStatusTone(status);
  const months = goal.targetDate ? monthsLeft(todayISO, goal.targetDate) : null;

  return (
    <GlassCard className="flex h-full flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-glass-sm bg-[var(--glass-subtle-bg)] text-text-secondary">
          <GoalIcon name={goal.icon} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpen}
            className="block max-w-full truncate rounded-sm text-left text-base font-medium text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            {goal.name}
          </button>
          <p className="truncate text-xs text-text-muted">
            {accountName ? `Na účte ${accountName}` : "Vyhradené — peniaze ostávajú na bežnom účte"}
          </p>
        </div>
        <GlassBadge tone={tone === "neutral" ? "neutral" : tone}>{SAVINGS_STATUS_LABELS[status]}</GlassBadge>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <p className="tabular-nums">
          <span className="font-display text-2xl font-semibold text-text-primary">{formatEurCents(saved)}</span>
          <span className="text-sm text-text-muted"> z {formatEurCents(goal.targetCents)}</span>
        </p>
        <span className="text-sm tabular-nums text-text-secondary">{Math.min(percent, 100)} %</span>
      </div>
      <ProgressBar value={percent} tone={BAR_TONE[tone]} label={`${goal.name}: našetrené ${Math.min(percent, 100)} %`} />

      <p className="text-sm text-text-secondary">
        {status === "reached" ? (
          <>Hotovo{goal.targetDate ? ` · termín ${formatIsoDate(goal.targetDate)}` : ""}</>
        ) : goal.targetDate && monthly !== null ? (
          <>
            {status === "overdue" ? "Termín bol " : "Do "}
            {formatIsoDate(goal.targetDate)} ·{" "}
            <span className="tabular-nums text-text-primary">{formatEurCents(monthly)}</span>
            {status === "overdue" ? " chýba" : " mesačne"}
            {months !== null && months > 0 && (
              <span className="text-text-muted">
                {" "}
                ({months} {monthsWord(months)})
              </span>
            )}
          </>
        ) : (
          <>Bez termínu · zostáva {formatEurCents(goal.targetCents - saved)}</>
        )}
      </p>

      {linkedGoal && (
        <Link
          href="/ciele"
          className="flex w-fit items-center gap-1.5 rounded-sm text-xs text-text-muted hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <Link2 className="size-3.5" aria-hidden />
          Cieľ: {linkedGoal}
        </Link>
      )}

      {/* Quiet on purpose: a card of accent bars out-shouted "Nový cieľ" (shape review). */}
      {onContribute && (
        <div className="mt-auto flex justify-end gap-2 pt-1">
          <GlassButton variant="ghost" onClick={() => onContribute(true)} aria-label={`Výber — ${goal.name}`}>
            Výber
          </GlassButton>
          <GlassButton variant="secondary" onClick={() => onContribute(false)} aria-label={`Vklad — ${goal.name}`}>
            <Plus className="size-4" aria-hidden />
            Vklad
          </GlassButton>
        </div>
      )}
    </GlassCard>
  );
}

function DateChips({ value, onChange, todayISO }: { value: string; onChange: (date: string) => void; todayISO: string }) {
  const yesterdayISO = addDaysISO(todayISO, -1);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {[
        { value: todayISO, text: "Dnes" },
        { value: yesterdayISO, text: "Včera" },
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

/** Exported for the plan page (F6 A8), which opens it prefilled with what the month is missing. */
export function ContributionForm({
  goal,
  initialWithdraw,
  initialAmountCents,
  accounts,
  todayISO,
  onClose,
}: {
  goal: SavingsGoalView | null;
  initialWithdraw: boolean;
  initialAmountCents?: number;
  accounts: SavingsAccountOption[];
  todayISO: string;
  onClose: () => void;
}) {
  const ids = useId();
  const otherAccounts = accounts.filter((account) => account.id !== goal?.accountId);
  const savingsAccount = accounts.find((account) => account.id === goal?.accountId)?.name;
  const defaultOther = (otherAccounts.find((account) => account.type === "checking") ?? otherAccounts[0])?.id;

  const [withdraw, setWithdraw] = useState(initialWithdraw);
  const [amount, setAmount] = useState(initialAmountCents ? formatCentsForInput(initialAmountCents) : "");
  const [date, setDate] = useState(todayISO);
  const [note, setNote] = useState("");
  const [transfer, setTransfer] = useState(Boolean(savingsAccount && defaultOther));
  const [otherAccountId, setOtherAccountId] = useState(defaultOther);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseEurInputToCents(amount);
    if (!goal || cents === null || cents <= 0) {
      setError("Zadaj sumu, napríklad 200.");
      return;
    }
    setPending(true);
    const result = await addSavingsContribution({
      goalId: goal.id,
      amountCents: withdraw ? -cents : cents,
      date,
      note: note.trim() || undefined,
      transferAccountId: savingsAccount && transfer ? otherAccountId : undefined,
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
      open={goal !== null}
      onClose={onClose}
      title={`${withdraw ? "Výber" : "Vklad"} — ${goal?.name ?? ""}`}
      description={savingsAccount ? `Cieľ sporí na účte ${savingsAccount}.` : "Len vyhradené — na účtoch sa nič nepresúva."}
    >
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <div role="group" aria-label="Typ pohybu" className="flex w-fit rounded-glass-sm bg-[var(--glass-subtle-bg)] p-0.5">
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={withdraw === value}
              onClick={() => setWithdraw(value)}
              className={cn(
                "min-h-8 rounded-[10px] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                withdraw === value ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text-primary",
              )}
            >
              {value ? "Výber" : "Vklad"}
            </button>
          ))}
        </div>

        <Field label="Suma" htmlFor={`${ids}-amount`}>
          <GlassInput
            id={`${ids}-amount`}
            autoFocus
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              setError(null);
            }}
            className="h-12 font-display text-xl tabular-nums"
          />
        </Field>

        <DateChips value={date} onChange={setDate} todayISO={todayISO} />

        {savingsAccount && otherAccounts.length > 0 && (
          <div className="flex flex-col gap-2 rounded-glass-sm bg-white/5 p-3">
            <label className="flex items-start gap-2.5 text-sm text-text-primary">
              <GlassCheckbox checked={transfer} onCheckedChange={(value) => setTransfer(value === true)} />
              <span>
                Zapísať aj ako prevod
                <span className="block text-xs text-text-muted">Objaví sa v transakciách, do výdavkov sa nepočíta.</span>
              </span>
            </label>
            {transfer && (
              <div className="flex flex-wrap items-center gap-2 pl-8 text-sm text-text-secondary">
                <ArrowLeftRight className="size-4 shrink-0" aria-hidden />
                {withdraw && <span>z {savingsAccount} na</span>}
                <GlassSelect value={otherAccountId} onValueChange={setOtherAccountId}>
                  <GlassSelectTrigger aria-label={withdraw ? "Na účet" : "Z účtu"} className="min-w-40">
                    <GlassSelectValue />
                  </GlassSelectTrigger>
                  <GlassSelectContent level="solid">
                    {otherAccounts.map((account) => (
                      <GlassSelectItem key={account.id} value={account.id}>
                        {account.name}
                      </GlassSelectItem>
                    ))}
                  </GlassSelectContent>
                </GlassSelect>
                {!withdraw && <span>→ {savingsAccount}</span>}
              </div>
            )}
          </div>
        )}

        <GlassInput
          aria-label="Poznámka"
          placeholder="Poznámka (voliteľné)"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />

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
            {pending ? "Ukladám…" : withdraw ? "Zapísať výber" : "Zapísať vklad"}
          </GlassButton>
        </div>
      </form>
    </ResponsiveFormOverlay>
  );
}

function GoalDetailSheet({
  computed,
  onClose,
  onEdit,
}: {
  computed: Computed | null;
  onClose: () => void;
  onEdit: (goal: SavingsGoalView) => void;
}) {
  const removeContribution = useServerAction(deleteSavingsContribution);
  const archive = useServerAction(archiveSavingsGoal, { successMessage: "Cieľ archivovaný.", onSuccess: onClose });
  const remove = useServerAction(deleteSavingsGoal, { successMessage: "Cieľ zmazaný.", onSuccess: onClose });
  const contributions = computed ? [...computed.goal.contributions].reverse() : [];

  return (
    <GlassSheet open={computed !== null} onOpenChange={(open) => !open && onClose()}>
      <GlassSheetContent side="responsive" className="flex flex-col gap-4 overflow-y-auto">
        {computed && (
          <>
            <div className="pr-8">
              <GlassSheetTitle className="font-display text-lg font-semibold">{computed.goal.name}</GlassSheetTitle>
              <GlassSheetDescription className="text-sm tabular-nums text-text-muted">
                {formatEurCents(computed.saved)} z {formatEurCents(computed.goal.targetCents)} ·{" "}
                {SAVINGS_STATUS_LABELS[computed.status]}
              </GlassSheetDescription>
            </div>

            <section aria-labelledby="savings-history">
              <h3 id="savings-history" className="text-xs text-text-muted">
                Vklady a výbery
              </h3>
              {contributions.length === 0 ? (
                <p className="mt-2 text-sm text-text-muted">Zatiaľ žiadny vklad.</p>
              ) : (
                <ul className="mt-1.5 flex flex-col">
                  {contributions.map((contribution) => (
                    <li key={contribution.id} className="flex items-center gap-3 border-t border-white/5 py-2 first:border-t-0">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-text-primary">{formatIsoDate(contribution.date)}</span>
                        <span className="block truncate text-xs text-text-muted">
                          {[contribution.transfer ? "prevod" : "vyhradené", contribution.note].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span
                        className={cn("text-sm tabular-nums", contribution.amountCents < 0 ? "text-negative" : "text-text-primary")}
                      >
                        {contribution.amountCents > 0 ? "+" : ""}
                        {formatEurCents(contribution.amountCents)}
                      </span>
                      <ConfirmButton
                        label="Zmazať"
                        // Deleting a contribution with a transfer removes both legs (the owner, 24. 11.) — say so up front.
                        confirmLabel={contribution.transfer ? "Zmazať aj prevod?" : "Naozaj zmazať?"}
                        disabled={removeContribution.isPending}
                        onConfirm={() => removeContribution.run({ id: contribution.id })}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {contributions.some((contribution) => contribution.transfer) && (
                <p className="mt-2 text-xs text-text-muted">
                  Zmazanie vkladu s prevodom zmaže aj prevod — obe strany v transakciách.
                </p>
              )}
            </section>

            <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-white/5 pt-4">
              <GlassButton variant="secondary" onClick={() => onEdit(computed.goal)}>
                <Pencil className="size-4" aria-hidden />
                Upraviť cieľ
              </GlassButton>
              <GlassButton variant="ghost" disabled={archive.isPending} onClick={() => archive.run({ id: computed.goal.id })}>
                Archivovať
              </GlassButton>
              <ConfirmButton
                label="Zmazať cieľ"
                confirmLabel="Naozaj? Prevody ostanú"
                className="ml-auto"
                disabled={remove.isPending}
                onConfirm={() => remove.run({ id: computed.goal.id })}
              />
            </div>
          </>
        )}
      </GlassSheetContent>
    </GlassSheet>
  );
}

function SavingsGoalForm({
  open,
  goal,
  accounts,
  linkableGoals,
  todayISO,
  onClose,
}: {
  open: boolean;
  goal: SavingsGoalView | null;
  accounts: SavingsAccountOption[];
  linkableGoals: LinkableGoal[];
  todayISO: string;
  onClose: () => void;
}) {
  const ids = useId();
  const savingsDefault = (accounts.find((account) => account.type === "savings") ?? accounts[0])?.id;
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(goal ? (goal.targetCents / 100).toFixed(2).replace(".", ",") : "");
  const [deadline, setDeadline] = useState(goal?.targetDate ?? "");
  const [where, setWhere] = useState<"account" | "earmark">(goal?.accountId ? "account" : "earmark");
  const [accountId, setAccountId] = useState(goal?.accountId ?? savingsDefault);
  const [goalId, setGoalId] = useState(goal?.goalId ?? "none");
  const [icon, setIcon] = useState(goal?.icon ?? "PiggyBank");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseEurInputToCents(target);
    if (!name.trim() || cents === null || cents <= 0) {
      setError("Vyplň názov a cieľovú sumu.");
      return;
    }
    const input = {
      name: name.trim(),
      targetCents: cents,
      targetDate: deadline || undefined,
      accountId: where === "account" ? accountId : undefined,
      goalId: goalId === "none" ? undefined : goalId,
      icon,
    };
    setPending(true);
    const result = goal ? await updateSavingsGoal({ ...input, id: goal.id }) : await createSavingsGoal(input);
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
      title={goal ? "Upraviť sporiaci cieľ" : "Nový sporiaci cieľ"}
      description="Suma a termín stačia — „koľko mesačne“ sa dopočíta."
    >
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <Field label="Názov" htmlFor={`${ids}-name`}>
          <GlassInput
            id={`${ids}-name`}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Rezerva, dovolenka…"
          />
        </Field>

        <fieldset>
          <legend className="mb-1 text-sm text-text-secondary">Ikona</legend>
          <div role="radiogroup" aria-label="Ikona" className="flex flex-wrap gap-1.5">
            {GOAL_ICON_NAMES.map((iconName) => (
              <button
                key={iconName}
                type="button"
                role="radio"
                aria-checked={icon === iconName}
                aria-label={GOAL_ICON_LABELS_SK[iconName]}
                title={GOAL_ICON_LABELS_SK[iconName]}
                onClick={() => setIcon(iconName)}
                className={cn(
                  "flex size-10 items-center justify-center rounded-glass-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  icon === iconName
                    ? "bg-[var(--glass-strong-bg)] text-text-primary shadow-[inset_0_-2px_0_0_var(--accent)]"
                    : "text-text-muted hover:bg-white/5 hover:text-text-primary",
                )}
              >
                <GoalIcon name={iconName} className="size-5" />
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Cieľová suma" htmlFor={`${ids}-target`}>
            <GlassInput
              id={`${ids}-target`}
              inputMode="decimal"
              placeholder="0,00"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
          </Field>
          <Field label="Termín (voliteľné)" htmlFor={`${ids}-deadline`}>
            <GlassInput
              id={`${ids}-deadline`}
              type="date"
              min={goal ? undefined : todayISO}
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
              className="[color-scheme:dark]"
            />
          </Field>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm text-text-secondary">Kde sú peniaze</legend>
          {(
            [
              ["earmark", "Len vyhradené", "Ostávajú na bežnom účte, vklad je len záznam."],
              ["account", "Na samostatnom účte", "Vklad môže zapísať aj prevod na tento účet."],
            ] as const
          ).map(([value, title, hint]) => (
            <label
              key={value}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-glass-sm p-2.5 text-sm",
                where === value ? "bg-white/10" : "hover:bg-white/5",
                value === "account" && accounts.length === 0 && "pointer-events-none opacity-50",
              )}
            >
              <input
                type="radio"
                name={`${ids}-where`}
                checked={where === value}
                disabled={value === "account" && accounts.length === 0}
                onChange={() => setWhere(value)}
                className="mt-1 accent-[var(--accent)]"
              />
              <span>
                <span className="text-text-primary">{title}</span>
                <span className="block text-xs text-text-muted">{hint}</span>
              </span>
            </label>
          ))}
          {where === "account" && (
            <GlassSelect value={accountId} onValueChange={setAccountId}>
              <GlassSelectTrigger aria-label="Účet" className="ml-8 w-auto">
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
          )}
        </fieldset>

        <Field label="Prepojiť s cieľom (voliteľné)" htmlFor={`${ids}-goal`}>
          <GlassSelect value={goalId} onValueChange={setGoalId}>
            <GlassSelectTrigger id={`${ids}-goal`} className="w-full">
              <GlassSelectValue />
            </GlassSelectTrigger>
            <GlassSelectContent level="solid">
              <GlassSelectItem value="none">Bez prepojenia</GlassSelectItem>
              {linkableGoals.map((linkable) => (
                <GlassSelectItem key={linkable.id} value={linkable.id}>
                  {linkable.name}
                </GlassSelectItem>
              ))}
            </GlassSelectContent>
          </GlassSelect>
        </Field>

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
            {pending ? "Ukladám…" : goal ? "Uložiť zmeny" : "Vytvoriť cieľ"}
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
