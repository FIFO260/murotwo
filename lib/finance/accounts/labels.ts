import type { AccountType } from "@/lib/finance/accounts/schemas";

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Bežný účet",
  savings: "Sporiaci účet",
  cash: "Hotovosť",
  investment: "Investičný účet",
  credit_card: "Kreditná karta",
};

export const ACCOUNT_TYPE_OPTIONS: { value: AccountType; label: string }[] = Object.entries(
  ACCOUNT_TYPE_LABELS,
).map(([value, label]) => ({ value: value as AccountType, label }));
