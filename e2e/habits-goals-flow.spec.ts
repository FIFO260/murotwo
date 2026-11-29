import { expect, test, type Page } from "@playwright/test";

import { bratislavaISODate } from "./dates";

// Reuses e2e/global.setup.ts's authenticated session — no new auth
// infrastructure needed (same as e2e/tasks-flow.spec.ts,
// e2e/finance-flow.spec.ts).

const DAILY_HABIT = "E2E Habit Daily";
const COUNTABLE_HABIT = "E2E Habit Countable";
const GOAL = "E2E Fitness Goal";
const MILESTONE = "E2E Test Milestone";

function row(page: Page, text: string) {
  return page.locator("li", { hasText: text });
}

/** StatTile/adherence blocks render label and value as sibling <p> elements — see components/glass/StatTile.tsx. */
function siblingValue(page: Page, label: string) {
  return page.locator(`xpath=//p[text()="${label}"]/following-sibling::p[1]`);
}

async function deleteHabit(page: Page, title: string) {
  if ((await row(page, title).count()) === 0) return;
  await row(page, title).first().getByText(title).click();
  await page.getByRole("button", { name: "Upraviť návyk" }).click();
  // Two-click delete guard (HabitFormDialog) — the first click only arms it.
  await page.getByRole("button", { name: "Zmazať" }).click();
  await page.getByRole("button", { name: "Naozaj zmazať?" }).click();
  await expect(row(page, title)).toHaveCount(0);
}

async function deleteGoal(page: Page, title: string) {
  if ((await row(page, title).count()) === 0) return;
  await row(page, title).first().click();
  await page.getByRole("button", { name: "Upraviť cieľ" }).click();
  await page.getByRole("button", { name: "Zmazať" }).click();
  await page.getByRole("button", { name: "Naozaj zmazať?" }).click();
  await expect(row(page, title)).toHaveCount(0);
}

test("create habits, check in, backfill, link to a goal, toggle a milestone, check in via command palette, then clean up", async ({
  page,
}) => {
  // Idempotent against a previous aborted run — cleanup both ends first.
  await page.goto("/ciele");
  await deleteGoal(page, GOAL);
  await page.goto("/navyky");
  await deleteHabit(page, DAILY_HABIT);
  await deleteHabit(page, COUNTABLE_HABIT);

  // --- Create a daily boolean habit and a daily countable habit ---
  await page.getByRole("main").getByRole("button", { name: "Nový návyk" }).click();
  await page.getByLabel("Názov").fill(DAILY_HABIT);
  await page.getByRole("button", { name: "Vytvoriť návyk" }).click();
  await expect(row(page, DAILY_HABIT)).toHaveCount(1);

  await page.getByRole("main").getByRole("button", { name: "Nový návyk" }).click();
  await page.getByLabel("Názov").fill(COUNTABLE_HABIT);
  await page.getByLabel("Denný číselný cieľ (napr. 8 pohárov vody)").check();
  await page.getByLabel("Cieľové množstvo").fill("3");
  await page.getByLabel("Jednotka").fill("pohárov");
  await page.getByRole("button", { name: "Vytvoriť návyk" }).click();
  await expect(row(page, COUNTABLE_HABIT)).toHaveCount(1);

  // --- Check in the daily habit today, then backfill yesterday ---
  await row(page, DAILY_HABIT).getByRole("checkbox").click();
  await row(page, DAILY_HABIT).first().getByText(DAILY_HABIT).click();
  await expect(siblingValue(page, "Aktuálny streak (dní)")).toHaveText("1");

  const yesterdayISO = bratislavaISODate(-1);

  await page.getByRole("button", { name: "Doplniť spätne" }).click();
  await page.getByLabel("Dátum").fill(yesterdayISO);
  // Boolean habit: "Splnené" is a checkbox, already checked by default.
  await expect(page.getByRole("checkbox", { name: "Splnené" })).toBeChecked();
  await page.getByRole("button", { name: "Uložiť" }).click();
  await expect(siblingValue(page, "Aktuálny streak (dní)")).toHaveText("2");
  await page.keyboard.press("Escape");

  // --- Create a goal, then link the countable habit to it ---
  await page.goto("/ciele");
  await page.getByRole("main").getByRole("button", { name: "Nový cieľ" }).click();
  await page.getByLabel("Názov").fill(GOAL);
  await page.getByLabel("Oblasť").click();
  await page.getByRole("option", { name: "Zdravie" }).click();
  await page.getByRole("button", { name: "Vytvoriť cieľ" }).click();
  await expect(row(page, GOAL)).toHaveCount(1);

  await page.goto("/navyky");
  await row(page, COUNTABLE_HABIT).first().getByText(COUNTABLE_HABIT).click();
  await page.getByRole("button", { name: "Upraviť návyk" }).click();
  await page.getByLabel("Prepojený cieľ").click();
  await page.getByRole("option", { name: GOAL }).click();
  await page.getByRole("button", { name: "Uložiť" }).click();
  await page.keyboard.press("Escape");

  // --- Add a milestone to the goal, toggle it, progress must increase ---
  await page.goto("/ciele");
  await row(page, GOAL).first().click();
  const percentLocator = page.getByRole("dialog").locator("span", { hasText: "%" }).first();
  const percentBefore = Number((await percentLocator.textContent())?.replace("%", "").trim());

  await page.getByPlaceholder("Nový míľnik").fill(MILESTONE);
  await page.getByPlaceholder("Nový míľnik").press("Enter");
  await expect(page.getByText(MILESTONE)).toBeVisible();
  await page.getByRole("dialog").getByRole("checkbox").first().click();

  await expect(async () => {
    const percentAfter = Number((await percentLocator.textContent())?.replace("%", "").trim());
    expect(percentAfter).toBeGreaterThan(percentBefore);
  }).toPass();
  await page.keyboard.press("Escape");

  // --- Check in the countable habit via the command palette: +1, then +1 again and undo it ---
  // The topbar search opens the palette (same as Cmd/Ctrl+K) — avoids an OS-specific keyboard modifier.
  // ("+" opens the quick transaction since F6 QE.)
  async function paletteCheckIn(expectedLabel: string) {
    await page.getByRole("button", { name: /^Hľadať/ }).click();
    // Habits only appear once something is typed — an empty Cmd+K, Enter must never check one off.
    await expect(page.locator("[cmdk-item]", { hasText: COUNTABLE_HABIT })).toHaveCount(0);
    await page.getByPlaceholder(/Hľadaj/).fill(COUNTABLE_HABIT);
    const paletteItem = page.locator("[cmdk-item]", { hasText: expectedLabel });
    await expect(paletteItem).toBeVisible();
    await paletteItem.click();
    // The palette closes immediately while setHabitLog keeps running — wait
    // for its toast so the next step doesn't race the in-flight mutation.
    await expect(page.getByText(`Zaznačené: ${expectedLabel}`)).toBeVisible();
  }

  await paletteCheckIn(`${COUNTABLE_HABIT} (0/3 → 1/3 pohárov)`);
  await page.goto("/navyky");
  await expect(row(page, COUNTABLE_HABIT).getByText("1/3 pohárov")).toBeVisible();

  await paletteCheckIn(`${COUNTABLE_HABIT} (1/3 → 2/3 pohárov)`);
  // Wait for the undo's Server Action before reloading — a reload right after
  // the click aborts the in-flight POST and the count stays at 2/3 (flaky in
  // full-suite runs, found in F5).
  const undone = page.waitForResponse(
    (response) => response.request().method() === "POST" && (response.request().postData() ?? "").includes('"count":1'),
  );
  await page.getByRole("button", { name: "Späť" }).click();
  await undone;
  await expect(async () => {
    await page.reload();
    await expect(row(page, COUNTABLE_HABIT).getByText("1/3 pohárov")).toBeVisible({ timeout: 1000 });
  }).toPass();

  // --- Cleanup ---
  await deleteHabit(page, DAILY_HABIT);
  await deleteHabit(page, COUNTABLE_HABIT);
  await page.goto("/ciele");
  await deleteGoal(page, GOAL);
});
