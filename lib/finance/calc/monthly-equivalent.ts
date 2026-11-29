import { RRule } from "rrule";

/**
 * Normalizes a recurring payment's amount to a monthly equivalent — a
 * yearly €120 insurance bill isn't a €120/month expense, it's €10/month.
 * Mirrors Muro's monthly/yearly subscription-cycle total.
 */
export function monthlyEquivalentCents(amountCents: number, rrule: string): number {
  try {
    const { freq, interval } = RRule.fromString(rrule).origOptions;
    const everyInterval = interval ?? 1;

    if (freq === RRule.YEARLY) return amountCents / (12 * everyInterval);
    if (freq === RRule.WEEKLY) return (amountCents * (52 / 12)) / everyInterval;
    if (freq === RRule.MONTHLY) return amountCents / everyInterval;
    return amountCents;
  } catch {
    return amountCents;
  }
}
