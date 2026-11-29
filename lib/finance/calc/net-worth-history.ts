import { accountBalanceCents } from "@/lib/finance/calc/balance";

type Account = { id: string; opening_balance_cents: number };
type Transaction = { account_id: string; date: string; amount_cents: number };

/** Combined balance across all given accounts, as of the end of each date in `datesAscending`. */
export function netWorthDailyTotals(
  accounts: Account[],
  transactions: Transaction[],
  datesAscending: string[],
): number[] {
  return datesAscending.map((date) =>
    accounts.reduce((sum, account) => {
      const upToDate = transactions.filter(
        (transaction) => transaction.account_id === account.id && transaction.date <= date,
      );
      return sum + accountBalanceCents(account.opening_balance_cents, upToDate);
    }, 0),
  );
}
