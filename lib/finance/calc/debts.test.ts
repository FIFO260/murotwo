import { describe, expect, it } from "vitest";

import {
  debtReminders,
  debtTransactionSign,
  debtTotals,
  netDebtCentsAt,
  dueState,
  nextDebtStatus,
  personBalances,
  remainingCents,
  settledAtISO,
  sortOpenDebts,
  type DebtInput,
} from "@/lib/finance/calc/debts";

const TODAY = "2026-11-24";

function debt(overrides: Partial<DebtInput>): DebtInput {
  return {
    id: "d",
    contactId: "peter",
    direction: "owes_me",
    amountCents: 5000,
    dueDate: null,
    status: "open",
    payments: [],
    ...overrides,
  };
}

describe("remainingCents", () => {
  it("subtracts partial repayments", () => {
    expect(remainingCents(debt({ payments: [{ amountCents: 2000 }, { amountCents: 500 }] }))).toBe(2500);
  });

  it("never goes negative and is zero once settled or forgiven", () => {
    expect(remainingCents(debt({ payments: [{ amountCents: 9000 }] }))).toBe(0);
    expect(remainingCents(debt({ status: "settled" }))).toBe(0);
    expect(remainingCents(debt({ status: "forgiven" }))).toBe(0);
  });
});

describe("dueState", () => {
  it("classifies by days to the due date", () => {
    expect(dueState(null, TODAY)).toEqual({ kind: "none" });
    expect(dueState("2026-11-21", TODAY)).toEqual({ kind: "overdue", days: 3 });
    expect(dueState("2026-11-24", TODAY)).toEqual({ kind: "today" });
    expect(dueState("2026-12-01", TODAY)).toEqual({ kind: "soon", days: 7 });
    expect(dueState("2026-12-02", TODAY)).toEqual({ kind: "later", days: 8 });
  });
});

describe("sortOpenDebts", () => {
  it("puts dated debts first by date, undated last, and drops closed ones", () => {
    const sorted = sortOpenDebts([
      debt({ id: "none-1" }),
      debt({ id: "dec", dueDate: "2026-12-10" }),
      debt({ id: "overdue", dueDate: "2026-11-01" }),
      debt({ id: "settled", dueDate: "2026-10-01", status: "settled" }),
      debt({ id: "none-2" }),
    ]);
    expect(sorted.map((d) => d.id)).toEqual(["overdue", "dec", "none-1", "none-2"]);
  });
});

describe("personBalances and debtTotals", () => {
  const debts = [
    debt({ contactId: "peter", direction: "owes_me", amountCents: 5000, payments: [{ amountCents: 1000 }] }),
    debt({ contactId: "peter", direction: "i_owe", amountCents: 1500 }),
    debt({ contactId: "jana", direction: "i_owe", amountCents: 20000 }),
    debt({ contactId: "milan", direction: "owes_me", amountCents: 3000, status: "settled" }),
  ];

  it("nets each person, biggest balance first, skipping people with nothing open", () => {
    expect(personBalances(debts)).toEqual([
      { contactId: "jana", owesMeCents: 0, iOweCents: 20000, netCents: -20000 },
      { contactId: "peter", owesMeCents: 4000, iOweCents: 1500, netCents: 2500 },
    ]);
  });

  it("totals what is owed both ways", () => {
    expect(debtTotals(debts)).toEqual({ owesMeCents: 4000, iOweCents: 21500, netCents: -17500 });
  });
});

describe("debtReminders", () => {
  it("lists only what I owe that is due within 7 days or overdue", () => {
    const reminders = debtReminders(
      [
        debt({ id: "mine-soon", direction: "i_owe", dueDate: "2026-11-28" }),
        debt({ id: "mine-overdue", direction: "i_owe", dueDate: "2026-11-20" }),
        debt({ id: "mine-later", direction: "i_owe", dueDate: "2026-12-20" }),
        debt({ id: "mine-undated", direction: "i_owe" }),
        debt({ id: "theirs-soon", direction: "owes_me", dueDate: "2026-11-25" }),
        debt({ id: "mine-paid", direction: "i_owe", dueDate: "2026-11-25", payments: [{ amountCents: 5000 }] }),
      ],
      TODAY,
    );
    expect(reminders.map((d) => d.id)).toEqual(["mine-overdue", "mine-soon"]);
  });
});

describe("nextDebtStatus", () => {
  it("settles at the full amount and reopens below it", () => {
    expect(nextDebtStatus({ amountCents: 5000, status: "open" }, 5000)).toBe("settled");
    expect(nextDebtStatus({ amountCents: 5000, status: "settled" }, 4000)).toBe("open");
  });

  it("leaves a forgiven debt alone", () => {
    expect(nextDebtStatus({ amountCents: 5000, status: "forgiven" }, 0)).toBe("forgiven");
  });
});

describe("debtTransactionSign", () => {
  it("lending takes money out, its repayment brings it back; borrowing the other way", () => {
    expect(debtTransactionSign("owes_me", "create")).toBe(-1);
    expect(debtTransactionSign("owes_me", "payment")).toBe(1);
    expect(debtTransactionSign("i_owe", "create")).toBe(1);
    expect(debtTransactionSign("i_owe", "payment")).toBe(-1);
  });
});

describe("settledAtISO", () => {
  it("is the latest payment date once settled, null otherwise", () => {
    const payments = [{ date: "2026-11-02" }, { date: "2026-11-20" }, { date: "2026-11-10" }];
    expect(settledAtISO("settled", payments)).toBe("2026-11-20");
    expect(settledAtISO("open", payments)).toBeNull();
    expect(settledAtISO("forgiven", payments)).toBeNull();
  });
});

describe("netDebtCentsAt", () => {
  const lent = {
    direction: "owes_me" as const,
    amountCents: 50000,
    date: "2026-11-01",
    status: "settled" as const,
    settledAt: "2026-11-20",
    payments: [
      { amountCents: 20000, date: "2026-11-10" },
      { amountCents: 30000, date: "2026-11-20" },
    ],
  };
  const borrowed = {
    direction: "i_owe" as const,
    amountCents: 8000,
    date: "2026-11-05",
    status: "open" as const,
    settledAt: null,
    payments: [],
  };

  it("counts a debt from its date, less repayments made by then, until it closes", () => {
    expect(netDebtCentsAt([lent, borrowed], "2026-10-31")).toBe(0);
    expect(netDebtCentsAt([lent, borrowed], "2026-11-01")).toBe(50000);
    expect(netDebtCentsAt([lent, borrowed], "2026-11-05")).toBe(42000);
    expect(netDebtCentsAt([lent, borrowed], "2026-11-10")).toBe(22000);
    expect(netDebtCentsAt([lent, borrowed], "2026-11-20")).toBe(-8000);
  });

  it("drops a forgiven debt from the day it was forgiven", () => {
    const forgiven = { ...borrowed, status: "forgiven" as const, settledAt: "2026-11-15" };
    expect(netDebtCentsAt([forgiven], "2026-11-14")).toBe(-8000);
    expect(netDebtCentsAt([forgiven], "2026-11-15")).toBe(0);
  });
});
