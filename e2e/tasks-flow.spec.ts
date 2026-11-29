import { expect, test, type Page } from "@playwright/test";

import { bratislavaISODate } from "./dates";

// Reuses e2e/global.setup.ts's authenticated session — no new auth
// infrastructure needed. Kanban's "To do -> Rozpracované" move is driven by
// a real page.mouse down/move/up sequence with intermediate steps, not
// locator.dragTo() — dnd-kit's keyboard sensor turned out not to cross
// between columns via sortableKeyboardCoordinates in this dnd-kit version
// (verified: it kept reporting the item dropped over itself), and a
// single-shot synthetic drag (e.g. a browser-automation tool's one-step
// drag gesture) never crosses PointerSensor's activation-distance
// threshold either. Playwright's own low-level mouse API dispatches real
// sequential pointermove events, which is what actually works.

const KANBAN_TASK = "E2E Review PR 142";
const RECURRING_TASK = "E2E Zalievať kvetiny";

function row(page: Page, text: string) {
  return page.locator("li", { hasText: text });
}

/**
 * Deletes every task with this exact title, visiting both the open and
 * the collapsed "Hotové" rows — self-healing against a previous run's
 * aborted cleanup, so the suite stays idempotent even after a failure.
 */
async function deleteAllMatching(page: Page, title: string) {
  await page.getByRole("tab", { name: "Zoznam" }).click();

  // The "Hotové" group is a native <details> — read its `open` state
  // rather than blindly clicking the summary, which would just toggle it
  // (closing it again on a second call in the same test, hiding its rows
  // from further actions and hanging any click() waiting on them).
  const hotoveDetails = page.locator("details", { hasText: "Hotové" });
  if (await hotoveDetails.count() > 0) {
    const isOpen = await hotoveDetails.evaluate((el) => (el as HTMLDetailsElement).open);
    if (!isOpen) await hotoveDetails.locator("summary").click();
  }

  let remaining = await row(page, title).count();
  while (remaining > 0) {
    await row(page, title).first().getByText(title).click();
    // Delete is a two-click guard (confirmingDelete in TaskFormSheet): the
    // first click only arms it and relabels the button "Naozaj zmazať?" —
    // "Zmazať" still substring-matches that label, so the same locator
    // re-queried on the second click hits the now-armed button.
    await page.getByRole("button", { name: "Zmazať" }).click();
    await page.getByRole("button", { name: "Zmazať" }).click();
    await expect(row(page, title)).toHaveCount(remaining - 1);
    remaining -= 1;
  }
}

test("create task, move it on kanban, complete a recurring task, next occurrence appears, then cleans up", async ({
  page,
}) => {
  await page.goto("/ulohy");
  await deleteAllMatching(page, KANBAN_TASK);
  await deleteAllMatching(page, RECURRING_TASK);

  // --- Create a plain task and move it on the kanban board ---
  await page.getByRole("tab", { name: "Kanban" }).click();
  await page.getByRole("main").getByRole("button", { name: "Nová úloha" }).click();
  await page.getByLabel("Názov").fill(KANBAN_TASK);
  await page.getByRole("button", { name: "Vytvoriť úlohu" }).click();
  await expect(page.locator('[data-column="status:todo"]').getByText(KANBAN_TASK)).toBeVisible();

  const handle = row(page, KANBAN_TASK).getByRole("button", { name: "Presunúť úlohu" });
  const handleBox = await handle.boundingBox();
  const targetBox = await page.locator('[data-column="status:in_progress"]').boundingBox();
  if (!handleBox || !targetBox) throw new Error("Could not measure the drag handle or target column.");

  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + 40, { steps: 20 });
  await page.mouse.up();
  await expect(page.locator('[data-column="status:in_progress"]').getByText(KANBAN_TASK)).toBeVisible();

  // --- Create a daily recurring task due today, then complete it ---
  await page.getByRole("tab", { name: "Zoznam" }).click();
  await page.getByRole("main").getByRole("button", { name: "Nová úloha" }).click();
  await page.getByLabel("Názov").fill(RECURRING_TASK);
  const today = bratislavaISODate();
  await page.getByLabel("Termín").fill(today);
  await page.getByLabel("Opakovanie").click();
  await page.getByRole("option", { name: "Denne", exact: true }).click();
  await page.getByRole("button", { name: "Vytvoriť úlohu" }).click();
  await expect(row(page, RECURRING_TASK)).toHaveCount(1);

  await row(page, RECURRING_TASK).getByRole("checkbox").click();
  // Completing inserts the next occurrence before marking the original
  // done (§6 of the F3 plan) — two rows with this title now exist: the
  // struck-through original (inside the collapsed "Hotové" section) and
  // the freshly generated next occurrence.
  await expect(row(page, RECURRING_TASK)).toHaveCount(2);

  // --- Cleanup, order doesn't matter (no FK dependency between tasks) ---
  await deleteAllMatching(page, RECURRING_TASK);

  await page.getByRole("tab", { name: "Kanban" }).click();
  await page.locator('[data-column="status:in_progress"]').getByText(KANBAN_TASK).click();
  await page.getByRole("button", { name: "Zmazať" }).click();
  await page.getByRole("button", { name: "Zmazať" }).click();
  await expect(row(page, KANBAN_TASK)).toHaveCount(0);
});
