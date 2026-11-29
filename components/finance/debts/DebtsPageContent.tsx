"use client";

import { ArrowDownLeft, ArrowUpRight, ChevronDown, HandCoins, Plus } from "lucide-react";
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
} from "@/components/glass";
import { addDaysISO } from "@/lib/dates";
import {
  addDebtPayment,
  createDebt,
  deleteContact,
  deleteDebt,
  deleteDebtPayment,
  forgiveDebt,
  updateDebt,
} from "@/lib/finance/debts/actions";
import type { ContactView, DebtView } from "@/lib/finance/debts/queries";
import {
  debtTotals,
  dueState,
  personBalances,
  remainingCents,
  sortOpenDebts,
  type DebtDirection,
  type DueState,
} from "@/lib/finance/calc/debts";
import { formatIsoDate } from "@/lib/format";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { formatCentsForInput, formatEurCents, parseEurInputToCents } from "@/lib/money";
import { cn } from "@/lib/utils";

// F6 A6 — debts per the approved shape (the owner, 24. 11. 2026): totals, people
// as filter chips, open debts by due date, optional "Dlhy" transactions.

export type DebtAccountOption = { id: string; name: string };

const TRANSACTION_HINT = "S kategóriou Dlhy — nepočíta sa do príjmov, výdavkov ani rozpočtov.";

function dueLabel(state: DueState): { text: string; tone: "negative" | "warning" | "neutral" } | null {
  switch (state.kind) {
    case "overdue":
      return { text: `Po splatnosti ${state.days} ${state.days === 1 ? "deň" : state.days < 5 ? "dni" : "dní"}`, tone: "negative" };
    case "today":
      return { text: "Splatné dnes", tone: "warning" };
    case "soon":
      return { text: `Splatné o ${state.days} ${state.days === 1 ? "deň" : state.days < 5 ? "dni" : "dní"}`, tone: "warning" };
    default:
      return null;
  }
}

export function DebtsPageContent({
  debts,
  contacts,
  accounts,
  todayISO,
}: {
  debts: DebtView[];
  contacts: ContactView[];
  accounts: DebtAccountOption[];
  todayISO: string;
}) {
  const [person, setPerson] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [showIdle, setShowIdle] = useState(false);
  // Bumped per open so each form starts fresh; editing carries the debt id.
  const [form, setForm] = useState<{ session: number; editId: string | null } | null>(null);
  const [paying, setPaying] = useState<{ id: string; session: number } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const removeContact = useServerAction(deleteContact, { successMessage: "Osoba zmazaná." });

  const name = (contactId: string) => contacts.find((c) => c.id === contactId)?.name ?? "";
  const totals = debtTotals(debts);
  const balances = personBalances(debts);
  const visible = debts.filter((debt) => person === null || debt.contactId === person);
  const open = sortOpenDebts(visible);
  const closed = visible.filter((debt) => debt.status !== "open").reverse();
  const idleContacts = contacts.filter((contact) => contact.debtCount === 0);
  const detail = debts.find((debt) => debt.id === detailId) ?? null;
  const payingDebt = debts.find((debt) => debt.id === paying?.id) ?? null;
  const editing = debts.find((debt) => debt.id === form?.editId) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex gap-1.5">
            <dt className="text-text-secondary">Dlžia mi</dt>
            <dd className="font-medium tabular-nums text-positive">{formatEurCents(totals.owesMeCents)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-text-secondary">Dlžím</dt>
            <dd className="font-medium tabular-nums text-text-primary">{formatEurCents(totals.iOweCents)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-text-secondary">Bilancia</dt>
            <dd className={cn("font-medium tabular-nums", totals.netCents >= 0 ? "text-positive" : "text-negative")}>
              {totals.netCents > 0 ? "+" : ""}
              {formatEurCents(totals.netCents)}
            </dd>
          </div>
        </dl>
        <GlassButton onClick={() => setForm({ session: Date.now(), editId: null })}>
          <Plus className="size-4" aria-hidden />
          Nový dlh
        </GlassButton>
      </div>

      {balances.length > 0 && (
        <nav aria-label="Podľa osoby" className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0">
          <ul className="flex min-w-max gap-2">
            <li>
              <PersonChip active={person === null} onClick={() => setPerson(null)}>
                Všetci
              </PersonChip>
            </li>
            {balances.map((balance) => (
              <li key={balance.contactId}>
                <PersonChip active={person === balance.contactId} onClick={() => setPerson(balance.contactId)}>
                  {name(balance.contactId)}
                  <span className={cn("tabular-nums", balance.netCents >= 0 ? "text-positive" : "text-negative")}>
                    {balance.netCents > 0 ? "+" : ""}
                    {formatEurCents(balance.netCents)}
                  </span>
                </PersonChip>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {open.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title={person ? "S touto osobou nič otvorené" : "Žiadne otvorené dlhy"}
          description="Zapíš, keď niekomu požičiaš alebo si požičiaš ty — aj čiastočné splátky."
        />
      ) : (
        <GlassCard className="p-2">
          <ul className="flex flex-col">
            {open.map((debt) => (
              <DebtRow
                key={debt.id}
                debt={debt}
                contactName={name(debt.contactId)}
                todayISO={todayISO}
                onOpen={() => setDetailId(debt.id)}
                onPay={() => setPaying({ id: debt.id, session: Date.now() })}
              />
            ))}
          </ul>
        </GlassCard>
      )}

      {closed.length > 0 && (
        <section>
          <button
            type="button"
            aria-expanded={showClosed}
            onClick={() => setShowClosed((value) => !value)}
            className="flex items-center gap-1.5 rounded-glass-sm text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <ChevronDown className={cn("size-4", !showClosed && "-rotate-90")} aria-hidden />
            Vyrovnané · <span className="tabular-nums">{closed.length}</span>
          </button>
          {showClosed && (
            <GlassCard className="mt-3 p-2">
              <ul className="flex flex-col">
                {closed.map((debt) => (
                  <DebtRow
                    key={debt.id}
                    debt={debt}
                    contactName={name(debt.contactId)}
                    todayISO={todayISO}
                    onOpen={() => setDetailId(debt.id)}
                  />
                ))}
              </ul>
            </GlassCard>
          )}
        </section>
      )}

      {idleContacts.length > 0 && (
        <section>
          <button
            type="button"
            aria-expanded={showIdle}
            onClick={() => setShowIdle((value) => !value)}
            className="flex items-center gap-1.5 rounded-glass-sm text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <ChevronDown className={cn("size-4", !showIdle && "-rotate-90")} aria-hidden />
            Osoby bez dlhov · <span className="tabular-nums">{idleContacts.length}</span>
          </button>
          {showIdle && (
            <GlassCard className="mt-3 p-2">
              <ul className="flex flex-col">
                {idleContacts.map((contact) => (
                  <li key={contact.id} className="flex items-center gap-3 rounded-glass-sm px-2 py-1.5">
                    <span id={`contact-${contact.id}`} className="min-w-0 flex-1 truncate text-sm text-text-primary">
                      {contact.name}
                    </span>
                    <ConfirmButton
                      label="Zmazať osobu"
                      confirmLabel="Naozaj zmazať?"
                      describedBy={`contact-${contact.id}`}
                      disabled={removeContact.isPending}
                      onConfirm={() => removeContact.run({ id: contact.id })}
                    />
                  </li>
                ))}
              </ul>
            </GlassCard>
          )}
        </section>
      )}

      <DebtForm
        key={form ? `form-${form.session}` : "form-closed"}
        open={form !== null}
        debt={editing}
        contactName={editing ? name(editing.contactId) : ""}
        contacts={contacts}
        accounts={accounts}
        todayISO={todayISO}
        onClose={() => setForm(null)}
      />

      <PaymentForm
        key={paying ? `pay-${paying.session}` : "pay-closed"}
        debt={payingDebt}
        contactName={payingDebt ? name(payingDebt.contactId) : ""}
        accounts={accounts}
        todayISO={todayISO}
        onClose={() => setPaying(null)}
      />

      <DebtDetailSheet
        debt={detail}
        contactName={detail ? name(detail.contactId) : ""}
        onClose={() => setDetailId(null)}
        onEdit={() => detail && setForm({ session: Date.now(), editId: detail.id })}
      />
    </div>
  );
}

function PersonChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex min-h-9 items-center gap-2 rounded-glass-sm px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
        active
          ? "bg-[var(--glass-strong-bg)] text-text-primary shadow-[inset_0_-2px_0_0_var(--accent)]"
          : "border border-white/10 bg-[var(--glass-subtle-bg)] text-text-secondary hover:text-text-primary",
      )}
    >
      {children}
    </button>
  );
}

function DebtRow({
  debt,
  contactName,
  todayISO,
  onOpen,
  onPay,
}: {
  debt: DebtView;
  contactName: string;
  todayISO: string;
  onOpen: () => void;
  onPay?: () => void;
}) {
  const rest = remainingCents(debt);
  const owesMe = debt.direction === "owes_me";
  const due = debt.status === "open" ? dueLabel(dueState(debt.dueDate, todayISO)) : null;
  const Icon = owesMe ? ArrowDownLeft : ArrowUpRight;
  const label = debt.description || (owesMe ? "Požičal(a) som" : "Požičal(a) mi");

  // Two lines, so a phone keeps the name readable: who · what + amount on top,
  // direction / dates / due / Splátka below (one line squeezed it to "J." — shape review).
  return (
    <li className="flex gap-3 rounded-glass-sm px-2 py-2.5 hover:bg-white/5">
      <span
        className={cn(
          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-glass-sm bg-[var(--glass-subtle-bg)]",
          owesMe ? "text-positive" : "text-text-secondary",
        )}
        aria-hidden
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <button
            type="button"
            onClick={onOpen}
            className="min-w-0 flex-1 truncate rounded-sm text-left text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <span className="font-medium">{contactName}</span>
            <span className="text-text-secondary"> · {label}</span>
          </button>
          <span className="shrink-0 text-right tabular-nums">
            <span className={cn("text-sm font-medium", owesMe ? "text-positive" : "text-text-primary")}>
              {formatEurCents(debt.status === "open" ? rest : debt.amountCents)}
            </span>
            {debt.status === "open" && rest < debt.amountCents && (
              <span className="text-xs text-text-muted"> z {formatEurCents(debt.amountCents)}</span>
            )}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
          <span>{owesMe ? "Dlží mi" : "Dlžím"}</span>
          <span className="whitespace-nowrap">· od {formatIsoDate(debt.date)}</span>
          {debt.dueDate && debt.status === "open" && !due && (
            <span className="whitespace-nowrap">· splatné {formatIsoDate(debt.dueDate)}</span>
          )}
          {debt.status === "forgiven" && <span>· odpustené</span>}
          {due && <GlassBadge tone={due.tone}>{due.text}</GlassBadge>}
          {onPay && (
            <GlassButton
              variant="secondary"
              className="ml-auto min-h-8 px-3 py-1 text-xs"
              onClick={onPay}
              aria-label={`Splátka — ${contactName}, ${label}`}
            >
              Splátka
            </GlassButton>
          )}
        </div>
      </div>
    </li>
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

function TransactionOption({
  checked,
  onCheckedChange,
  accountId,
  onAccountChange,
  accounts,
  hint,
}: {
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  accountId: string;
  onAccountChange: (id: string) => void;
  accounts: DebtAccountOption[];
  hint: string;
}) {
  if (accounts.length === 0) return null;
  return (
    <div className="flex flex-col gap-2 rounded-glass-sm bg-white/5 p-3">
      <label className="flex items-start gap-2.5 text-sm text-text-primary">
        <GlassCheckbox checked={checked} onCheckedChange={(value) => onCheckedChange(value === true)} />
        <span>
          Zapísať aj ako transakciu na účet
          <span className="block text-xs text-text-muted">{hint}</span>
        </span>
      </label>
      {checked && (
        <GlassSelect value={accountId} onValueChange={onAccountChange}>
          <GlassSelectTrigger aria-label="Účet" className="ml-8 w-auto">
            <GlassSelectValue />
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
    </div>
  );
}

function DebtForm({
  open,
  debt,
  contactName,
  contacts,
  accounts,
  todayISO,
  onClose,
}: {
  open: boolean;
  /** Editing this debt; null = a new one. */
  debt: DebtView | null;
  contactName: string;
  contacts: ContactView[];
  accounts: DebtAccountOption[];
  todayISO: string;
  onClose: () => void;
}) {
  const ids = useId();
  const [direction, setDirection] = useState<DebtDirection>(debt?.direction ?? "owes_me");
  const [personName, setPersonName] = useState(contactName);
  const [amount, setAmount] = useState(debt ? formatCentsForInput(debt.amountCents) : "");
  const [description, setDescription] = useState(debt?.description ?? "");
  const [date, setDate] = useState(debt?.date ?? todayISO);
  const [dueDate, setDueDate] = useState(debt?.dueDate ?? "");
  const [withTransaction, setWithTransaction] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const typed = personName.trim().toLocaleLowerCase("sk");
  const existing = contacts.find((c) => c.name.toLocaleLowerCase("sk") === typed);
  const matches = typed === "" || existing ? [] : contacts.filter((c) => c.name.toLocaleLowerCase("sk").includes(typed));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseEurInputToCents(amount);
    if (!personName.trim()) {
      setError("Zadaj osobu.");
      return;
    }
    if (cents === null || cents <= 0) {
      setError("Zadaj sumu, napríklad 25.");
      return;
    }
    const fields = {
      direction,
      // An existing person keeps their exact spelling, whatever case was typed.
      contactName: existing?.name ?? personName.trim(),
      amountCents: cents,
      description: description.trim() || undefined,
      date,
      dueDate: dueDate || undefined,
    };
    setPending(true);
    const result = debt
      ? await updateDebt({ id: debt.id, ...fields })
      : await createDebt({ ...fields, transactionAccountId: withTransaction && accountId ? accountId : undefined });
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
      title={debt ? "Upraviť dlh" : "Nový dlh"}
      description="Kto komu, koľko a dokedy."
    >
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <div role="group" aria-label="Smer" className="flex w-fit rounded-glass-sm bg-[var(--glass-subtle-bg)] p-0.5">
          {(
            [
              ["owes_me", "Dlží mi"],
              ["i_owe", "Dlžím"],
            ] as const
          ).map(([value, text]) => (
            <button
              key={value}
              type="button"
              aria-pressed={direction === value}
              onClick={() => setDirection(value)}
              className={cn(
                "min-h-8 rounded-[10px] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                direction === value ? "bg-accent text-accent-foreground" : "text-text-secondary hover:text-text-primary",
              )}
            >
              {text}
            </button>
          ))}
        </div>

        <Field label="Osoba" htmlFor={`${ids}-person`}>
          <GlassInput
            id={`${ids}-person`}
            autoFocus
            autoComplete="off"
            placeholder="Meno"
            maxLength={80}
            value={personName}
            onChange={(event) => {
              setPersonName(event.target.value);
              setError(null);
            }}
          />
          {matches.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-1.5" aria-label="Známe osoby">
              {matches.map((contact) => (
                <li key={contact.id}>
                  <button
                    type="button"
                    onClick={() => setPersonName(contact.name)}
                    className="min-h-8 rounded-glass-sm bg-white/5 px-2.5 text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    {contact.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {typed !== "" && !existing && matches.length === 0 && (
            <p className="text-xs text-text-muted">Nová osoba — pridá sa k ostatným.</p>
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Suma" htmlFor={`${ids}-amount`}>
            <GlassInput
              id={`${ids}-amount`}
              inputMode="decimal"
              placeholder="0,00"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                setError(null);
              }}
            />
          </Field>
          <Field label="Splatné (voliteľné)" htmlFor={`${ids}-due`}>
            <GlassInput
              id={`${ids}-due`}
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className="[color-scheme:dark]"
            />
          </Field>
        </div>

        <Field label="Za čo (voliteľné)" htmlFor={`${ids}-description`}>
          <GlassInput
            id={`${ids}-description`}
            placeholder="Obed, lístky, pôžička…"
            maxLength={200}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>

        <DateChips value={date} onChange={setDate} todayISO={todayISO} />

        {debt ? (
          debt.transaction && (
            <p className="text-xs text-text-muted">Prepojená transakcia sa upraví spolu s dlhom.</p>
          )
        ) : (
          <TransactionOption
            checked={withTransaction}
            onCheckedChange={setWithTransaction}
            accountId={accountId}
            onAccountChange={setAccountId}
            accounts={accounts}
            hint={`${direction === "owes_me" ? "Peniaze odišli z účtu." : "Peniaze prišli na účet."} ${TRANSACTION_HINT}`}
          />
        )}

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
            {pending ? "Ukladám…" : debt ? "Uložiť zmeny" : "Zapísať dlh"}
          </GlassButton>
        </div>
      </form>
    </ResponsiveFormOverlay>
  );
}

function PaymentForm({
  debt,
  contactName,
  accounts,
  todayISO,
  onClose,
}: {
  debt: DebtView | null;
  contactName: string;
  accounts: DebtAccountOption[];
  todayISO: string;
  onClose: () => void;
}) {
  const ids = useId();
  const rest = debt ? remainingCents(debt) : 0;
  const [amount, setAmount] = useState(debt ? formatCentsForInput(rest) : "");
  const [date, setDate] = useState(todayISO);
  const [note, setNote] = useState("");
  const [withTransaction, setWithTransaction] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const owesMe = debt?.direction === "owes_me";

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseEurInputToCents(amount);
    if (!debt || cents === null || cents <= 0) {
      setError("Zadaj sumu splátky.");
      return;
    }
    if (cents > rest) {
      setError(`Zostáva len ${formatEurCents(rest)}.`);
      return;
    }
    setPending(true);
    const result = await addDebtPayment({
      debtId: debt.id,
      amountCents: cents,
      date,
      note: note.trim() || undefined,
      transactionAccountId: withTransaction && accountId ? accountId : undefined,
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
      open={debt !== null}
      onClose={onClose}
      title={`Splátka — ${contactName}`}
      description={`${owesMe ? "Vracia ti" : "Vraciaš"} · zostáva ${formatEurCents(rest)}`}
    >
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
        <Field label="Suma" htmlFor={`${ids}-amount`}>
          <GlassInput
            id={`${ids}-amount`}
            autoFocus
            inputMode="decimal"
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value);
              setError(null);
            }}
            className="h-12 font-display text-xl tabular-nums"
          />
        </Field>
        <DateChips value={date} onChange={setDate} todayISO={todayISO} />
        <TransactionOption
          checked={withTransaction}
          onCheckedChange={setWithTransaction}
          accountId={accountId}
          onAccountChange={setAccountId}
          accounts={accounts}
          hint={`${owesMe ? "Peniaze prišli na účet." : "Peniaze odišli z účtu."} ${TRANSACTION_HINT}`}
        />
        <GlassInput
          aria-label="Poznámka"
          placeholder="Poznámka (voliteľné)"
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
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
            {pending ? "Ukladám…" : "Zapísať splátku"}
          </GlassButton>
        </div>
      </form>
    </ResponsiveFormOverlay>
  );
}

function DebtDetailSheet({
  debt,
  contactName,
  onClose,
  onEdit,
}: {
  debt: DebtView | null;
  contactName: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const removePayment = useServerAction(deleteDebtPayment);
  const forgive = useServerAction(forgiveDebt, { successMessage: "Zvyšok odpustený." });
  const remove = useServerAction(deleteDebt, { successMessage: "Dlh zmazaný.", onSuccess: onClose });
  const payments = debt ? [...debt.payments].reverse() : [];
  const keepsTransactions = debt !== null && (debt.transaction || debt.payments.some((payment) => payment.transaction));

  return (
    <GlassSheet open={debt !== null} onOpenChange={(open) => !open && onClose()}>
      <GlassSheetContent side="responsive" className="flex flex-col gap-4 overflow-y-auto">
        {debt && (
          <>
            <div className="pr-8">
              <GlassSheetTitle className="font-display text-lg font-semibold">
                {contactName} · {debt.description || "Dlh"}
              </GlassSheetTitle>
              <GlassSheetDescription className="text-sm tabular-nums text-text-muted">
                {debt.direction === "owes_me" ? "Dlží mi" : "Dlžím"} {formatEurCents(debt.amountCents)} ·{" "}
                <span className="whitespace-nowrap">od {formatIsoDate(debt.date)}</span>
                {debt.dueDate && (
                  <>
                    {" "}
                    · <span className="whitespace-nowrap">splatné {formatIsoDate(debt.dueDate)}</span>
                  </>
                )}
                {debt.transaction && " · aj v transakciách"}
              </GlassSheetDescription>
            </div>
            <p className="text-sm text-text-secondary">
              Zostáva <span className="font-medium tabular-nums text-text-primary">{formatEurCents(remainingCents(debt))}</span>
              {debt.status === "settled" && " · vyrovnané"}
              {debt.status === "forgiven" && " · odpustené"}
            </p>

            <section aria-labelledby="debt-payments">
              <h3 id="debt-payments" className="text-xs text-text-muted">
                Splátky
              </h3>
              {payments.length === 0 ? (
                <p className="mt-2 text-sm text-text-muted">Zatiaľ žiadna splátka.</p>
              ) : (
                <ul className="mt-1.5 flex flex-col">
                  {payments.map((payment) => (
                    <li key={payment.id} className="flex items-center gap-3 border-t border-white/5 py-2 first:border-t-0">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-text-primary">{formatIsoDate(payment.date)}</span>
                        <span className="block truncate text-xs text-text-muted">
                          {[payment.transaction ? "aj v transakciách" : null, payment.note].filter(Boolean).join(" · ") || "len záznam"}
                        </span>
                      </span>
                      <span className="text-sm tabular-nums text-text-primary">{formatEurCents(payment.amountCents)}</span>
                      <ConfirmButton
                        label="Zmazať"
                        confirmLabel={payment.transaction ? "Zmazať aj transakciu?" : "Naozaj zmazať?"}
                        disabled={removePayment.isPending}
                        onConfirm={() => removePayment.run({ id: payment.id })}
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
              {debt.status === "open" && (
                <ConfirmButton
                  label="Odpustiť zvyšok"
                  confirmLabel="Naozaj odpustiť?"
                  icon={HandCoins}
                  disabled={forgive.isPending}
                  onConfirm={() => forgive.run({ id: debt.id })}
                />
              )}
              <ConfirmButton
                label="Zmazať dlh"
                confirmLabel={keepsTransactions ? "Naozaj? Transakcie ostanú" : "Naozaj zmazať?"}
                className="ml-auto"
                disabled={remove.isPending}
                onConfirm={() => remove.run({ id: debt.id })}
              />
            </div>
          </>
        )}
      </GlassSheetContent>
    </GlassSheet>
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
