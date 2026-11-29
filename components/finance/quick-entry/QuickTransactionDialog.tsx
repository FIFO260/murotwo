"use client";

import { History, RotateCcw, StickyNote, Wallet } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";

import {
  GlassButton,
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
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
import { useQuickEntry, type QuickEntryPrefill } from "@/components/finance/quick-entry/QuickEntryProvider";
import { addDaysISO, todayInTimeZone, toLocalISODate } from "@/lib/dates";
import { formatIsoDate } from "@/lib/format";
import type { QuickEntryContext } from "@/lib/finance/quick-entry/context";
import {
  matchSuggestions,
  normalizeCounterparty,
  type FrequentEntry,
  type Suggestion,
} from "@/lib/finance/quick-entry/suggest";
import { createTransaction, deleteTransaction } from "@/lib/finance/transactions/actions";
import { useIsPhone } from "@/lib/hooks/useIsPhone";
import { formatCentsForInput, formatEurCents, parseEurInputToCents } from "@/lib/money";
import { cn } from "@/lib/utils";

// F6 QE: the evening quick entry. Shape approved 24. 11. 2026 (plan §3):
// save-and-next, one "Kde / za čo" field (→ counterparty), suggestions and
// repeat chips from history, per-opening "Zapísané teraz" list with undo.

type Kind = "expense" | "income";

type SavedRow = { id: string; label: string; amountCents: number; meta: string };

const NO_CATEGORY = "none";

export function QuickTransactionDialog({ context }: { context: QuickEntryContext }) {
  const { open, setOpen, prefill } = useQuickEntry();
  const isPhone = useIsPhone();
  const [saved, setSaved] = useState<SavedRow[]>([]);
  const [session, setSession] = useState(0);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setSaved([]);
  }

  // A fresh form per opening (prefill from the palette, today's date, the
  // default account); the saved list lives for the whole opening.
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setSession((value) => value + 1);
  }

  const title = "Nová transakcia";
  // Focus goes to the amount (autoFocus), not Radix's first tabbable (a repeat chip).
  const keepAmountFocus = (event: Event) => event.preventDefault();
  // Radix listens for Esc in the capture phase: while the counterparty list is
  // open, Esc must only close the list (the combobox handles that itself).
  const escapeClosesListFirst = (event: KeyboardEvent) => {
    if (document.activeElement?.getAttribute("aria-expanded") === "true") event.preventDefault();
  };
  const description = "Suma, kde alebo za čo — zvyšok sa doplní podľa histórie.";
  const body = (
    <QuickEntryForm
      key={session}
      context={context}
      prefill={prefill}
      saved={saved}
      onSave={(row) => setSaved((rows) => [row, ...rows])}
      onUndo={(id) => setSaved((rows) => rows.filter((row) => row.id !== id))}
      onDone={() => onOpenChange(false)}
      isPhone={isPhone}
    />
  );

  if (isPhone) {
    return (
      <GlassSheet open={open} onOpenChange={onOpenChange}>
        <GlassSheetContent
          side="bottom"
          onOpenAutoFocus={keepAmountFocus}
          onEscapeKeyDown={escapeClosesListFirst}
          className="max-h-[92dvh] overflow-y-auto px-4 pb-0 pt-5"
        >
          <Header title={title} as={GlassSheetTitle} />
          <GlassSheetDescription className="sr-only">{description}</GlassSheetDescription>
          {body}
        </GlassSheetContent>
      </GlassSheet>
    );
  }

  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent
        onOpenAutoFocus={keepAmountFocus}
        onEscapeKeyDown={escapeClosesListFirst}
        className="top-[12vh] max-w-lg translate-y-0 p-5"
      >
        <Header title={title} as={GlassDialogTitle} />
        <GlassDialogDescription className="sr-only">{description}</GlassDialogDescription>
        {body}
      </GlassDialogContent>
    </GlassDialog>
  );
}

function Header({ title, as: Title }: { title: string; as: typeof GlassDialogTitle | typeof GlassSheetTitle }) {
  return (
    <div className="pr-9">
      <Title className="font-display text-lg font-semibold">{title}</Title>
    </div>
  );
}

function QuickEntryForm({
  context,
  prefill,
  saved,
  onSave,
  onUndo,
  onDone,
  isPhone,
}: {
  context: QuickEntryContext;
  prefill: QuickEntryPrefill | null;
  saved: SavedRow[];
  onSave: (row: SavedRow) => void;
  onUndo: (id: string) => void;
  onDone: () => void;
  isPhone: boolean;
}) {
  // The client's "today", not the layout's: the overlay can stay mounted past midnight.
  const todayISO = toLocalISODate(todayInTimeZone());
  const yesterdayISO = addDaysISO(todayISO, -1);
  const { suggestions, repeats, accounts, categories: allCategories } = context;
  const hasAccount = (id: string | null | undefined): id is string => accounts.some((account) => account.id === id);

  // "12,50 lidl" from the palette: a known counterparty fills in like a picked suggestion
  // (category, account, proper spelling); the typed amount and kind win. A repeated row
  // brings its own category and account instead.
  const prefillKind: Kind = prefill?.kind ?? "expense";
  const known = prefill?.label
    ? suggestions.find((suggestion) => suggestion.key === normalizeCounterparty(prefill.label))
    : undefined;
  const startCategoryId = prefill?.categoryId !== undefined ? prefill.categoryId : known?.categoryId;
  const startCategory = allCategories.find((c) => c.id === startCategoryId && c.kind === prefillKind);
  const startAccountId = [prefill?.accountId, known?.accountId, context.defaultAccountId].find(hasAccount) ?? null;

  const ids = useId();
  const amountRef = useRef<HTMLInputElement>(null);

  const [kind, setKind] = useState<Kind>(prefillKind);
  const [amountText, setAmountText] = useState(prefill?.amountCents ? formatCentsForInput(Math.abs(prefill.amountCents)) : "");
  const [label, setLabel] = useState(known?.label ?? prefill?.label ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(startCategory?.id ?? null);
  const [accountId, setAccountId] = useState<string | null>(startAccountId);
  const [date, setDate] = useState(todayISO);
  const [note, setNote] = useState<string | null>(null);
  const [filledFrom, setFilledFrom] = useState<string | null>(known?.label ?? null);
  const [listOpen, setListOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pending, setPending] = useState(false);

  const matches = listOpen ? matchSuggestions(label, suggestions, 5) : [];
  const categories = allCategories.filter((category) => category.kind === kind);

  function onAmountChange(raw: string) {
    // "+" anywhere flips to income, "-" to expense — the field itself keeps a magnitude.
    if (raw.includes("+")) setKind("income");
    else if (raw.includes("-")) setKind("expense");
    setAmountText(raw.replace(/[+-]/g, ""));
    setError(null);
  }

  function changeKind(next: Kind) {
    setKind(next);
    // A category of the other kind would be invalid — drop it rather than save a mismatch.
    if (categoryId && !allCategories.some((c) => c.id === categoryId && c.kind === next)) setCategoryId(null);
  }

  function applySuggestion(suggestion: Suggestion) {
    const suggestedKind: Kind = suggestion.typicalAmountCents > 0 ? "income" : "expense";
    const amountEmpty = amountText.trim() === "";
    const nextKind = amountEmpty ? suggestedKind : kind;
    setLabel(suggestion.label);
    if (amountEmpty) {
      setKind(suggestedKind);
      setAmountText(formatCentsForInput(Math.abs(suggestion.typicalAmountCents)));
    }
    const category = allCategories.find((c) => c.id === suggestion.categoryId);
    setCategoryId(category && category.kind === nextKind ? category.id : null);
    if (hasAccount(suggestion.accountId)) setAccountId(suggestion.accountId);
    setFilledFrom(suggestion.label);
    setListOpen(false);
  }

  function applyRepeat(entry: FrequentEntry) {
    setKind(entry.amountCents > 0 ? "income" : "expense");
    setAmountText(formatCentsForInput(Math.abs(entry.amountCents)));
    setLabel(entry.label);
    setCategoryId(entry.categoryId);
    if (hasAccount(entry.accountId)) setAccountId(entry.accountId);
    setDate(todayISO);
    setFilledFrom(entry.label);
    setError(null);
    // Filled, not saved: Enter (or Uložiť) still confirms — a stray tap never writes.
    amountRef.current?.focus();
    amountRef.current?.select();
  }

  function onLabelKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!listOpen) {
        setListOpen(true);
        setHighlight(0);
      } else setHighlight((value) => Math.min(value + 1, Math.max(matches.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((value) => Math.max(value - 1, 0));
    } else if (event.key === "Enter" && listOpen && matches[highlight]) {
      // Enter picks the highlighted counterparty; the next Enter saves.
      event.preventDefault();
      applySuggestion(matches[highlight]);
    } else if (event.key === "Escape" && listOpen) {
      // First Esc closes the list, not the whole overlay (see escapeClosesListFirst).
      setListOpen(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const cents = parseEurInputToCents(amountText);
    if (cents === null || cents <= 0) {
      setError("Zadaj sumu, napríklad 12,50.");
      amountRef.current?.focus();
      return;
    }
    if (!accountId) {
      setError("Vyber účet.");
      return;
    }
    const signed = kind === "expense" ? -cents : cents;
    const counterparty = label.trim();

    setPending(true);
    const result = await createTransaction({
      accountId,
      date,
      amountCents: signed,
      counterparty: counterparty || undefined,
      categoryId: categoryId ?? undefined,
      note: note?.trim() || undefined,
    });
    setPending(false);
    if (result.error || !result.id) {
      setError(result.error ?? "Transakciu sa nepodarilo vytvoriť.");
      return;
    }

    const shownLabel = counterparty || (kind === "expense" ? "Výdavok" : "Príjem");
    const category = allCategories.find((c) => c.id === categoryId)?.label ?? "Bez kategórie";
    const account = accounts.find((a) => a.id === accountId)?.name ?? "";
    const when = date === todayISO ? "dnes" : date === yesterdayISO ? "včera" : formatIsoDate(date);
    onSave({ id: result.id, label: shownLabel, amountCents: signed, meta: `${category} · ${account} · ${when}` });
    setAnnouncement(`Zapísané: ${shownLabel} ${formatEurCents(signed)}`);

    // Next entry: amount and counterparty cleared; account and date kept.
    setKind("expense");
    setAmountText("");
    setLabel("");
    setCategoryId(null);
    setNote(null);
    setFilledFrom(null);
    setError(null);
    amountRef.current?.focus();
  }

  async function undo(row: SavedRow) {
    const result = await deleteTransaction({ id: row.id });
    if (result.error) {
      toast.error(result.error);
      return;
    }
    onUndo(row.id);
    setAnnouncement(`Vrátené: ${row.label} ${formatEurCents(row.amountCents)}`);
  }

  const filledCategory = allCategories.find((c) => c.id === categoryId)?.label;
  const filledAccount = accounts.find((a) => a.id === accountId)?.name;

  if (accounts.length === 0) {
    return (
      <div className="mt-4 flex flex-col items-start gap-3 text-sm text-text-secondary">
        <p className="flex items-center gap-2">
          <Wallet className="size-4 shrink-0" aria-hidden />
          Transakcia potrebuje účet — zatiaľ nemáš žiadny aktívny.
        </p>
        <Link href="/financie/ucty" onClick={onDone}>
          <GlassButton variant="secondary">Pridať účet</GlassButton>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 flex flex-col gap-4" noValidate>
      {repeats.length > 0 && (
        <section aria-labelledby={`${ids}-repeat`} className="-mx-1">
          <h3 id={`${ids}-repeat`} className="flex items-center gap-1.5 px-1 text-xs text-text-muted">
            <RotateCcw className="size-3.5" aria-hidden />
            Zopakovať
          </h3>
          <ul className="mt-2 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
            {repeats.map((entry) => (
              <li key={`${entry.label}|${entry.amountCents}|${entry.accountId}`} className="shrink-0">
                <button
                  type="button"
                  onClick={() => applyRepeat(entry)}
                  className="flex min-h-9 items-center gap-2 rounded-glass-sm border border-white/10 bg-[var(--glass-subtle-bg)] px-3 text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <span className="max-w-[10rem] truncate">{entry.label}</span>
                  <span className={cn("tabular-nums", entry.amountCents > 0 ? "text-positive" : "text-text-muted")}>
                    {formatEurCents(entry.amountCents)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={`${ids}-amount`} className="text-sm text-text-secondary">
            Suma
          </label>
          <div role="group" aria-label="Typ transakcie" className="flex rounded-glass-sm bg-[var(--glass-subtle-bg)] p-0.5">
            {(["expense", "income"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                onClick={() => changeKind(value)}
                className={cn(
                  "min-h-8 rounded-[10px] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  kind === value ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text-primary",
                )}
              >
                {value === "expense" ? "Výdavok" : "Príjem"}
              </button>
            ))}
          </div>
        </div>
        <div className="relative">
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-display text-3xl",
              kind === "expense" ? "text-negative" : "text-positive",
            )}
          >
            {kind === "expense" ? "−" : "+"}
          </span>
          <GlassInput
            ref={amountRef}
            id={`${ids}-amount`}
            autoFocus
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={amountText}
            onChange={(event) => onAmountChange(event.target.value)}
            aria-invalid={error !== null && amountText.trim() === ""}
            aria-describedby={error ? `${ids}-error` : undefined}
            className="h-16 w-full pl-10 pr-10 font-display text-3xl tabular-nums placeholder:text-text-disabled"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-display text-xl text-text-muted"
          >
            €
          </span>
        </div>
        {error && (
          <p id={`${ids}-error`} role="alert" className="text-sm text-negative">
            {error}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${ids}-label`} className="text-sm text-text-secondary">
          Kde / za čo
        </label>
        <GlassInput
          id={`${ids}-label`}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={matches.length > 0}
          aria-controls={`${ids}-suggestions`}
          aria-activedescendant={matches.length > 0 ? `${ids}-option-${highlight}` : undefined}
          autoComplete="off"
          placeholder="Lidl, Bolt, káva…"
          value={label}
          onChange={(event) => {
            setLabel(event.target.value);
            setFilledFrom(null);
            setListOpen(event.target.value.trim() !== "");
            setHighlight(0);
          }}
          onKeyDown={onLabelKeyDown}
          onBlur={() => setListOpen(false)}
          className="w-full"
        />
        {matches.length > 0 && (
          <ul
            id={`${ids}-suggestions`}
            role="listbox"
            aria-label="Podľa histórie"
            // In the flow, not an overlay: an absolute list let the fields below show
            // through its glass (shape review) and could be clipped by the phone sheet.
            className="mt-1 rounded-glass-sm bg-white/5 p-1"
          >
            {matches.map((suggestion, index) => (
              <li
                key={suggestion.key}
                id={`${ids}-option-${index}`}
                role="option"
                aria-selected={index === highlight}
                // mousedown, not click: fires before the input's blur closes the list.
                onMouseDown={(event) => {
                  event.preventDefault();
                  applySuggestion(suggestion);
                }}
                onMouseEnter={() => setHighlight(index)}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-glass-sm px-3 py-2 text-sm",
                  index === highlight ? "bg-white/10 text-text-primary" : "text-text-secondary",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{suggestion.label}</span>
                  <span className="block truncate text-xs text-text-muted">
                    {allCategories.find((c) => c.id === suggestion.categoryId)?.label ?? "Bez kategórie"} ·{" "}
                    {suggestion.count}× za 6 mesiacov
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-text-muted">
                  zvyčajne{" "}
                  <span
                    className={cn(
                      "text-sm tabular-nums",
                      suggestion.typicalAmountCents > 0 ? "text-positive" : "text-text-secondary",
                    )}
                  >
                    {formatEurCents(Math.abs(suggestion.typicalAmountCents))}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {filledFrom && (
          <p className="flex items-center gap-1.5 text-xs text-text-muted">
            <History className="size-3.5 shrink-0" aria-hidden />
            Podľa histórie: {filledCategory ?? "bez kategórie"} · {filledAccount}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Kategória" htmlFor={`${ids}-category`}>
          <GlassSelect
            value={categoryId ?? NO_CATEGORY}
            onValueChange={(value) => setCategoryId(value === NO_CATEGORY ? null : value)}
          >
            <GlassSelectTrigger id={`${ids}-category`} className="w-full">
              <GlassSelectValue />
            </GlassSelectTrigger>
            <GlassSelectContent level="solid">
              <GlassSelectItem value={NO_CATEGORY}>Bez kategórie</GlassSelectItem>
              {categories.map((category) => (
                <GlassSelectItem key={category.id} value={category.id}>
                  {category.label}
                </GlassSelectItem>
              ))}
            </GlassSelectContent>
          </GlassSelect>
        </Field>
        <Field label="Účet" htmlFor={`${ids}-account`}>
          <GlassSelect value={accountId ?? undefined} onValueChange={setAccountId}>
            <GlassSelectTrigger id={`${ids}-account`} className="w-full">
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
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="sr-only" id={`${ids}-date-label`}>
          Dátum
        </span>
        {[
          { value: todayISO, text: "Dnes" },
          { value: yesterdayISO, text: "Včera" },
        ].map((option) => (
          <button
            key={option.text}
            type="button"
            aria-pressed={date === option.value}
            onClick={() => setDate(option.value)}
            className={cn(
              "min-h-9 rounded-glass-sm px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
              date === option.value
                ? "bg-[var(--glass-strong-bg)] text-text-primary underline decoration-accent decoration-2 underline-offset-[6px]"
                : "text-text-secondary hover:text-text-primary",
            )}
          >
            {option.text}
          </button>
        ))}
        <GlassInput
          type="date"
          aria-labelledby={`${ids}-date-label`}
          value={date}
          max={todayISO}
          onChange={(event) => event.target.value && setDate(event.target.value)}
          className="min-h-9 w-auto [color-scheme:dark]"
        />
        {note === null ? (
          <GlassButton type="button" variant="ghost" className="ml-auto min-h-9 gap-1.5" onClick={() => setNote("")}>
            <StickyNote className="size-4" aria-hidden />
            Poznámka
          </GlassButton>
        ) : (
          <GlassInput
            aria-label="Poznámka"
            autoFocus
            placeholder="Poznámka (voliteľné)"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="basis-full"
          />
        )}
      </div>

      {saved.length > 0 && (
        <section aria-labelledby={`${ids}-saved`}>
          <h3 id={`${ids}-saved`} className="text-xs text-text-muted">
            Zapísané teraz · <span className="tabular-nums">{saved.length}</span>
          </h3>
          <ul className="mt-1.5 flex max-h-44 flex-col overflow-y-auto">
            {saved.map((row) => (
              <li key={row.id} className="flex items-center gap-3 border-t border-white/5 py-2 first:border-t-0">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-text-primary">{row.label}</span>
                  <span className="block truncate text-xs text-text-muted">{row.meta}</span>
                </span>
                <span className={cn("text-sm tabular-nums", row.amountCents > 0 ? "text-positive" : "text-text-primary")}>
                  {formatEurCents(row.amountCents)}
                </span>
                <GlassButton
                  type="button"
                  variant="ghost"
                  className="min-h-8 px-2.5 text-xs"
                  aria-label={`Späť: ${row.label} ${formatEurCents(row.amountCents)}`}
                  onClick={() => undo(row)}
                >
                  Späť
                </GlassButton>
              </li>
            ))}
          </ul>
        </section>
      )}

      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>

      <div
        className={cn(
          "flex items-center gap-2",
          isPhone && "sticky bottom-0 -mx-4 bg-[var(--glass-solid-bg)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3",
        )}
      >
        {!isPhone && (
          <p className="mr-auto text-xs text-text-muted">
            <Kbd>Enter</Kbd> uloží a ďalšia · <Kbd>Esc</Kbd> zavrie
          </p>
        )}
        <GlassButton type="button" variant="secondary" onClick={onDone} className={cn(isPhone && "min-h-11 flex-1")}>
          Hotovo
        </GlassButton>
        <GlassButton type="submit" disabled={pending} className={cn(isPhone && "min-h-11 flex-[2]")}>
          {pending ? "Ukladám…" : "Uložiť"}
        </GlassButton>
      </div>
    </form>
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

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-text-secondary">{children}</kbd>;
}
