/**
 * A day in Europe/Bratislava as "YYYY-MM-DD", `offsetDays` from today — never
 * toISOString(): UTC is still the previous day between 00:00 and 01:00/02:00
 * CET/CEST, which made the flows fail after midnight.
 */
export function bratislavaISODate(offsetDays = 0): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bratislava" }).format(new Date());
  // Calendar arithmetic on a UTC midnight — no DST hour can push it into another day.
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}
