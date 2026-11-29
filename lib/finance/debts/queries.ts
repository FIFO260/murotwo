import "server-only";

import { debtReminders, remainingCents, type DebtDirection, type DebtInput } from "@/lib/finance/calc/debts";
import { createClient } from "@/lib/supabase/server";

const CONTACT_COLUMNS = "id, name";
const DEBT_COLUMNS =
  "id, contact_id, direction, amount_cents, description, date, due_date, status, settled_at, transaction_id, created_at";
const PAYMENT_COLUMNS = "id, debt_id, amount_cents, date, note, transaction_id";

export type ContactView = { id: string; name: string; debtCount: number };

export type DebtPaymentView = {
  id: string;
  amountCents: number;
  date: string;
  note: string | null;
  /** Recorded together with a transaction (deleting the payment removes it too). */
  transaction: boolean;
};

export type DebtView = Omit<DebtInput, "payments"> & {
  description: string | null;
  date: string;
  settledAt: string | null;
  /** The debt itself was recorded with a transaction on an account. */
  transaction: boolean;
  payments: DebtPaymentView[];
};

/** Every debt (open and closed) with its repayments, plus all contacts and how many debts each has. */
export async function getDebtsData(): Promise<{ debts: DebtView[]; contacts: ContactView[] }> {
  const supabase = await createClient();
  const [contacts, debts, payments] = await Promise.all([
    supabase.from("contacts").select(CONTACT_COLUMNS).order("name"),
    supabase.from("debts").select(DEBT_COLUMNS).order("date").order("created_at"),
    supabase.from("debt_payments").select(PAYMENT_COLUMNS).order("date").order("created_at"),
  ]);
  if (contacts.error) throw contacts.error;
  if (debts.error) throw debts.error;
  if (payments.error) throw payments.error;

  const debtViews: DebtView[] = debts.data.map((debt) => ({
    id: debt.id,
    contactId: debt.contact_id,
    direction: debt.direction as DebtDirection,
    amountCents: debt.amount_cents,
    description: debt.description,
    date: debt.date,
    dueDate: debt.due_date,
    status: debt.status as DebtView["status"],
    settledAt: debt.settled_at,
    transaction: debt.transaction_id !== null,
    payments: payments.data
      .filter((payment) => payment.debt_id === debt.id)
      .map((payment) => ({
        id: payment.id,
        amountCents: payment.amount_cents,
        date: payment.date,
        note: payment.note,
        transaction: payment.transaction_id !== null,
      })),
  }));

  return {
    debts: debtViews,
    contacts: contacts.data.map((contact) => ({
      id: contact.id,
      name: contact.name,
      debtCount: debtViews.filter((debt) => debt.contactId === contact.id).length,
    })),
  };
}

/** Overview reminders: what I owe, due within 7 days or overdue — label, remaining amount, due date. */
export async function getDebtReminders(todayISO: string) {
  const { debts, contacts } = await getDebtsData();
  return debtReminders(debts, todayISO).map((debt) => {
    const name = contacts.find((contact) => contact.id === debt.contactId)?.name ?? "";
    return {
      id: debt.id,
      label: `Dlh: ${name}${debt.description ? ` · ${debt.description}` : ""}`,
      amountCents: remainingCents(debt),
      dueDate: debt.dueDate as string,
    };
  });
}
