import type { HabitFrequency } from "@/lib/habits/calc/frequency";

export type TaskSummary = {
  dueToday: number;
  completedToday: number;
  overdue: number;
  nextTask: string | null;
  // Alongside nextTask's label so the card's check-off control has
  // something to call completeTask with, without a second round-trip.
  nextTaskId: string | null;
};

export type HabitToday = {
  id: string;
  label: string;
  streak: number;
  doneToday: boolean;
  /** null = boolean habit (checkbox); otherwise today's count vs. this field. */
  targetCount: number | null;
  /** Today's logged count — 0 if nothing logged yet. Ignored when targetCount is null. */
  todayCount: number;
  targetUnit: string | null;
  /** Only so the streak can carry its unit (days vs. weeks). */
  frequency: HabitFrequency;
};

/** Amounts in cents — never float, per project convention. */
export type FinanceMonthSummary = {
  incomeCents: number;
  expenseCents: number;
  budgetCents: number;
  spentPercent: number;
};

export type UpcomingPayment = {
  id: string;
  label: string;
  amountCents: number;
  dueInDays: number;
};

export type UpcomingEvent = {
  id: string;
  label: string;
  /** Relative Slovak label computed at request time ("dnes 14:00", "zajtra", "o 25 min"). */
  when: string;
  /** CSS colour of the identification dot. */
  color: string;
  sourceLabel: string;
  /** A check-up appointment (F8) — drawn with the stethoscope, like in the calendar. */
  isCheckup: boolean;
  /** Opens the event's day in /kalendar with its popover open. */
  href: string;
};

export type GoalProgress = {
  id: string;
  label: string;
  percent: number;
  /** null = no deadline set. */
  targetDate: string | null;
};

export type PortfolioSummary = {
  valueCents: number;
  changePercent: number;
  sparkline: number[];
  /** Quiet line when automatic ETF prices aren't coming (F7 block J). */
  priceNote?: string | null;
};

export type NetWorth = {
  totalCents: number;
  changePercent: number;
  sparkline: number[];
  /** Today's split (F6 A9): accounts + portfolio + debts (owed to me − owed by me). */
  breakdown?: { accountsCents: number; portfolioCents: number; debtsCents: number };
};

export type WeatherLocation = {
  id: string;
  name: string;
  lat: number;
  lon: number;
};

export type WeatherSnapshot = {
  temperatureC: number;
  condition: "clear" | "cloudy" | "rain" | "snow" | "storm" | "fog";
  humidityPercent: number;
};
