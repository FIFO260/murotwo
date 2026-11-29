import { generateKeyBetween } from "fractional-indexing";

/**
 * Manual drag order shared across every view that groups tasks (Kanban
 * columns, Zoznam date buckets, Projekty groups) — each view groups first,
 * then sorts by this key within the group. Wraps `fractional-indexing`
 * rather than hand-rolling key generation: getting concurrent-insert safety
 * and unbounded splitting right is easy to get subtly wrong.
 */
export function positionBetween(before: string | null, after: string | null): string {
  return generateKeyBetween(before, after);
}

export function positionAtEnd(existingPositions: string[]): string {
  const last = existingPositions.length > 0 ? existingPositions[existingPositions.length - 1] : null;
  return generateKeyBetween(last, null);
}

export function positionAtStart(existingPositions: string[]): string {
  const first = existingPositions.length > 0 ? existingPositions[0] : null;
  return generateKeyBetween(null, first);
}

/**
 * The key for dropping at `targetIndex` into a group whose *other* members
 * (the dragged task excluded) are already sorted by position. Shared by
 * every drag-and-drop view (Kanban/Zoznam/Projekty) so each one doesn't
 * reimplement the start/end/between branching.
 */
export function positionForIndex(sortedPositions: string[], targetIndex: number): string {
  if (sortedPositions.length === 0) return positionAtEnd([]);
  if (targetIndex <= 0) return positionAtStart(sortedPositions);
  if (targetIndex >= sortedPositions.length) return positionAtEnd(sortedPositions);
  return positionBetween(sortedPositions[targetIndex - 1], sortedPositions[targetIndex]);
}
