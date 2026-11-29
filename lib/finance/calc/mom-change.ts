/** 0→0 = 0 %, 0→x = 100 %, otherwise the usual relative change — matches the Muro dashboard convention. */
export function percentChange(previous: number, current: number): number {
  if (previous === 0) return current === 0 ? 0 : 100;
  return ((current - previous) / previous) * 100;
}
