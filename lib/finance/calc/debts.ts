import { daysBetweenISO } from "@/lib/dates";

// Debts (F6 A6): pure math over debts and their repayments. Amounts are
// positive; `direction` says who owes whom.

export type DebtDirection = "i_owe" | "owes_me";

export type DebtInput = {
  id: string;
  contactId: string;
  direction: DebtDirection;
  amountCents: number;
  dueDate: string | null;
  status: "open" | "settled" | "forgiven";
  payments: { amountCents: number }[];
};

export type DueState =
  | { kind: "none" }
  | { kind: "later"; days: number }
  | { kind: "soon"; days: number }
  | { kind: "today" }
  | { kind: "overdue"; days: number };

export const DUE_SOON_DAYS = 7;

/** What's still owed — never negative, and zero once settled or forgiven. */
export function remainingCents(debt: Pick<DebtInput, "amountCents" | "status" | "payments">): number {
  if (debt.status !== "open") return 0;
  const paid = debt.payments.reduce((sum, payment) => sum + payment.amountCents, 0);
  return Math.max(0, debt.amountCents - paid);
}

export function dueState(dueDate: string | null, todayISO: string): DueState {
  if (dueDate === null) return { kind: "none" };
  const days = daysBetweenISO(todayISO, dueDate);
  if (days < 0) return { kind: "overdue", days: -days };
  if (days === 0) return { kind: "today" };
  return days <= DUE_SOON_DAYS ? { kind: "soon", days } : { kind: "later", days };
}

/**
 * Open debts in reading order: overdue first (longest overdue on top), then by
 * due date, then those without one (oldest first by id order of input).
 */
export function sortOpenDebts<T extends Pick<DebtInput, "dueDate" | "status">>(debts: T[]): T[] {
  return debts
    .filter((debt) => debt.status === "open")
    .map((debt, index) => ({ debt, index }))
    .sort((a, b) => {
      if (a.debt.dueDate === null && b.debt.dueDate === null) return a.index - b.index;
      if (a.debt.dueDate === null) return 1;
      if (b.debt.dueDate === null) return -1;
      return a.debt.dueDate < b.debt.dueDate ? -1 : a.debt.dueDate > b.debt.dueDate ? 1 : a.index - b.index;
    })
    .map(({ debt }) => debt);
}

export type PersonBalance = { contactId: string; owesMeCents: number; iOweCents: number; netCents: number };

/** Per person: what they owe me, what I owe them, and the net (+ = they owe me). Only people with an open balance. */
export function personBalances(debts: DebtInput[]): PersonBalance[] {
  const byContact = new Map<string, PersonBalance>();
  for (const debt of debts) {
    const rest = remainingCents(debt);
    if (rest === 0) continue;
    const balance = byContact.get(debt.contactId) ?? { contactId: debt.contactId, owesMeCents: 0, iOweCents: 0, netCents: 0 };
    if (debt.direction === "owes_me") balance.owesMeCents += rest;
    else balance.iOweCents += rest;
    balance.netCents = balance.owesMeCents - balance.iOweCents;
    byContact.set(debt.contactId, balance);
  }
  return [...byContact.values()].sort((a, b) => Math.abs(b.netCents) - Math.abs(a.netCents));
}

export function debtTotals(debts: DebtInput[]): { owesMeCents: number; iOweCents: number; netCents: number } {
  let owesMeCents = 0;
  let iOweCents = 0;
  for (const debt of debts) {
    if (debt.direction === "owes_me") owesMeCents += remainingCents(debt);
    else iOweCents += remainingCents(debt);
  }
  return { owesMeCents, iOweCents, netCents: owesMeCents - iOweCents };
}

/**
 * Overview reminders (the owner, 24. 11. 2026): only what I owe, due within 7 days
 * or overdue, soonest first.
 */
export function debtReminders<T extends DebtInput>(debts: T[], todayISO: string): T[] {
  return sortOpenDebts(debts).filter((debt) => {
    if (debt.direction !== "i_owe" || remainingCents(debt) === 0) return false;
    const state = dueState(debt.dueDate, todayISO);
    return state.kind === "overdue" || state.kind === "today" || state.kind === "soon";
  });
}

/** Stored status after payments change: open ↔ settled follows the remainder; forgiven is the person's choice. */
export function nextDebtStatus(
  debt: Pick<DebtInput, "amountCents" | "status">,
  paidCents: number,
): "open" | "settled" | "forgiven" {
  if (debt.status === "forgiven") return "forgiven";
  return paidCents >= debt.amountCents ? "settled" : "open";
}

/**
 * Sign of the optional account transaction: lending (owes_me) takes money out
 * and its repayment brings it back; borrowing (i_owe) the other way round.
 */
export function debtTransactionSign(direction: DebtDirection, event: "create" | "payment"): 1 | -1 {
  const moneyIn = (direction === "i_owe") === (event === "create");
  return moneyIn ? 1 : -1;
}

/** When a debt closes by repayment: the date of the latest payment (null while open). */
export function settledAtISO(status: "open" | "settled" | "forgiven", payments: { date: string }[]): string | null {
  if (status !== "settled") return null;
  return payments.reduce<string | null>((latest, payment) => (latest === null || payment.date > latest ? payment.date : latest), null);
}

export type DebtHistoryInput = Pick<DebtInput, "direction" | "amountCents" | "status"> & {
  date: string;
  /** When it closed (settled or forgiven); null while open. */
  settledAt: string | null;
  payments: { amountCents: number; date: string }[];
};

/**
 * Owed to me minus owed by me at the end of `dateISO` (F6 A9 net worth): a
 * debt counts from its date until it closes, less the repayments made by then.
 */
export function netDebtCentsAt(debts: DebtHistoryInput[], dateISO: string): number {
  let net = 0;
  for (const debt of debts) {
    if (debt.date > dateISO) continue;
    if (debt.status !== "open" && debt.settledAt !== null && debt.settledAt <= dateISO) continue;
    const paid = debt.payments.filter((payment) => payment.date <= dateISO).reduce((sum, payment) => sum + payment.amountCents, 0);
    const rest = Math.max(0, debt.amountCents - paid);
    net += debt.direction === "owes_me" ? rest : -rest;
  }
  return net;
}
