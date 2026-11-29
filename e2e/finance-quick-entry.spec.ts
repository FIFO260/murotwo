import { expect, test, type Page } from "@playwright/test";
import { deleteTransactionRow } from "./transactions";

// F6 QE — the evening quick entry, as the dedicated e2e test user (never
// the owner). Creates its own account and category, removes everything after.
// Rows are scoped to <li> for the same reason as finance-flow.spec.ts.

const ACCOUNT_NAME = "E2E Quick Account";
const CATEGORY_NAME = "E2E Quick výdavky";
const PLACE = "E2E Kaviareň";

function row(page: Page, text: string) {
  return page.locator("li", { hasText: text });
}

function quickEntry(page: Page) {
  return page.getByRole("dialog", { name: "Nová transakcia" });
}

/** The shortcut listener exists only after hydration — retry the chord until the form is up. */
async function openWithShortcut(page: Page) {
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+Shift+E");
    await expect(quickEntry(page)).toBeVisible({ timeout: 1000 });
  }).toPass();
}

async function deleteAllRows(page: Page, text: string) {
  await page.goto("/financie/transakcie");
  while ((await row(page, text).count()) > 0) {
    const before = await row(page, text).count();
    await deleteTransactionRow(row(page, text).first());
    await expect(row(page, text)).toHaveCount(before - 1);
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto("/financie/ucty");
  await page.getByRole("button", { name: "Nový účet" }).click();
  await page.getByLabel("Názov").fill(ACCOUNT_NAME);
  await page.getByLabel("Počiatočný zostatok").fill("0");
  await page.getByRole("button", { name: "Vytvoriť účet" }).click();
  await expect(row(page, ACCOUNT_NAME)).toBeVisible();

  await page.goto("/financie/kategorie");
  await page.getByRole("button", { name: "Nová kategória" }).click();
  await page.getByLabel("Názov").fill(CATEGORY_NAME);
  await page.getByRole("button", { name: "Vytvoriť kategóriu" }).click();
  await expect(row(page, CATEGORY_NAME)).toBeVisible();
});

test.afterEach(async ({ page }) => {
  await deleteAllRows(page, PLACE);
  await page.goto("/financie/kategorie");
  await row(page, CATEGORY_NAME).getByRole("button", { name: "Zmazať kategóriu" }).click();
  await expect(row(page, CATEGORY_NAME)).toHaveCount(0);
  await page.goto("/financie/ucty");
  await row(page, ACCOUNT_NAME).getByRole("button", { name: "Zmazať účet" }).click();
  await expect(row(page, ACCOUNT_NAME)).toHaveCount(0);
});

test("shortcut → save and next → history prefill → undo → palette → repeat today", async ({ page }) => {
  // 1) Ctrl/Cmd+Shift+E, amount first (focused), then place, category and account by hand.
  await page.goto("/financie/transakcie");
  await openWithShortcut(page);
  const dialog = quickEntry(page);
  await expect(dialog.getByLabel("Suma")).toBeFocused();
  await page.keyboard.type("12,50");
  await dialog.getByLabel("Kde / za čo").fill(PLACE);
  await dialog.getByLabel("Kategória").click();
  await page.getByRole("option", { name: CATEGORY_NAME }).click();
  await dialog.getByLabel("Účet").click();
  await page.getByRole("option", { name: ACCOUNT_NAME }).click();
  await dialog.getByLabel("Suma").press("Enter");

  // Saved, and the form is ready for the next one: amount cleared and focused, account kept.
  await expect(dialog.getByText("Zapísané teraz · 1")).toBeVisible();
  await expect(dialog.getByLabel("Suma")).toHaveValue("");
  await expect(dialog.getByLabel("Suma")).toBeFocused();
  await expect(dialog.getByLabel("Účet")).toHaveText(ACCOUNT_NAME);

  // A second one, saved before closing, then undone from the list.
  // (Not "… 2": trailing numbers are branch/terminal numbers, so it would group with PLACE.)
  await page.keyboard.type("4");
  await dialog.getByLabel("Kde / za čo").fill(`${PLACE} Bistro`);
  await dialog.getByRole("button", { name: "Uložiť" }).click();
  await expect(dialog.getByText("Zapísané teraz · 2")).toBeVisible();
  await dialog.getByRole("button", { name: `Späť: ${PLACE} Bistro -4,00 €` }).click();
  await expect(dialog.getByText("Zapísané teraz · 1")).toBeVisible();
  await dialog.getByRole("button", { name: "Hotovo" }).click();

  // `next dev` can serve a stale shell right after a mutation (see finance-flow.spec.ts).
  await page.reload();
  await expect(row(page, PLACE)).toHaveCount(1);

  // 2) History: typing the place suggests it; Enter picks it and fills category, account and amount.
  await openWithShortcut(page);
  await dialog.getByLabel("Kde / za čo").fill("e2e kav");
  const option = dialog.getByRole("option", { name: new RegExp(PLACE) });
  await expect(option).toBeVisible();
  // First Esc closes only the suggestion list; ArrowDown brings it back.
  await dialog.getByLabel("Kde / za čo").press("Escape");
  await expect(option).toBeHidden();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Kde / za čo").press("ArrowDown");
  await expect(option).toBeVisible();
  await dialog.getByLabel("Kde / za čo").press("Enter");
  await expect(dialog.getByLabel("Kde / za čo")).toHaveValue(PLACE);
  await expect(dialog.getByLabel("Suma")).toHaveValue("12,50");
  await expect(dialog.getByLabel("Kategória")).toHaveText(CATEGORY_NAME);
  await expect(dialog.getByText(/Podľa histórie/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // 3) Palette: "7 e2e kaviareň" opens the form prefilled — the palette itself writes nothing.
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Hľadaj/).fill("7 e2e kaviareň");
  await page.locator("[cmdk-item]", { hasText: "Zapísať výdavok" }).click();
  await expect(dialog.getByLabel("Suma")).toHaveValue("7,00");
  await expect(dialog.getByLabel("Kde / za čo")).toHaveValue(PLACE);
  await expect(dialog.getByLabel("Kategória")).toHaveText(CATEGORY_NAME);
  await dialog.getByRole("button", { name: "Hotovo" }).click();

  // 4) "Zopakovať dnes" on a row fills the form with that row; it saves only on Uložiť.
  await row(page, PLACE).getByRole("button", { name: `Zopakovať dnes: ${PLACE}` }).click();
  await expect(dialog.getByLabel("Suma")).toHaveValue("12,50");
  await expect(dialog.getByLabel("Účet")).toHaveText(ACCOUNT_NAME);
  await dialog.getByRole("button", { name: "Hotovo" }).click();
  await expect(row(page, PLACE)).toHaveCount(1);

  // 5) Phone (F7 block A): the row itself opens the edit sheet, and repeat + delete live inside it.
  await page.setViewportSize({ width: 390, height: 844 });
  await row(page, PLACE).getByRole("button", { name: new RegExp(`^${PLACE}`) }).click();
  const sheet = page.getByRole("dialog", { name: "Upraviť transakciu" });
  await expect(sheet.getByLabel("Suma")).toHaveValue("12,50");
  await expect(sheet.getByRole("button", { name: "Zopakovať dnes" })).toBeVisible();
  // Delete is two-step: the first tap only arms it.
  await sheet.getByRole("button", { name: "Zmazať", exact: true }).click();
  await expect(sheet.getByRole("button", { name: "Naozaj zmazať?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(row(page, PLACE)).toHaveCount(1);
});

test("phone: the Fab opens quick entry as a sheet without horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  await page.getByRole("button", { name: "Nová transakcia" }).last().click();
  const dialog = quickEntry(page);
  await expect(dialog.getByLabel("Suma")).toBeFocused();
  await expect(dialog.getByRole("button", { name: "Uložiť" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});
