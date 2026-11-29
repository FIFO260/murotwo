import type { Locator } from "@playwright/test";

/**
 * Deletes the transaction in `row` with its hover action (desktop viewport): delete is two-step since F7 block A —
 * the first click arms the button, the second confirms.
 */
export async function deleteTransactionRow(row: Locator) {
  await row.hover();
  await row.getByRole("button", { name: "Zmazať transakciu" }).click();
  await row.getByRole("button", { name: "Naozaj zmazať?" }).click();
}
