export type BudgetStatus = "good" | "warning" | "critical" | "exceeded";

/**
 * Single source of truth for budget health: good<70% / warning 70–89% /
 * critical 90–99% (Muro dashboard thresholds) plus an explicit "exceeded"
 * state at ≥100% for the spec's 100% alert. `exceeded` shares critical's
 * color (both are "negative") — only the label differs.
 */
export function budgetStatus(spentPercent: number): BudgetStatus {
  if (spentPercent >= 100) return "exceeded";
  if (spentPercent >= 90) return "critical";
  if (spentPercent >= 70) return "warning";
  return "good";
}

export function budgetStatusTone(status: BudgetStatus): "positive" | "warning" | "negative" {
  if (status === "good") return "positive";
  if (status === "warning") return "warning";
  return "negative";
}
