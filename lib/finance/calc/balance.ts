/** Transfer legs already carry the correct signed amount for their own account — no special-casing needed here. */
export function accountBalanceCents(
  openingBalanceCents: number,
  transactions: { amount_cents: number }[],
): number {
  return transactions.reduce((sum, transaction) => sum + transaction.amount_cents, openingBalanceCents);
}
