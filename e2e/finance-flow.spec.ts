import { expect, test, type Page } from "@playwright/test";
import { deleteTransactionRow } from "./transactions";

// Everything here runs as the dedicated e2e test user (see global.setup.ts)
// — RLS means it can only ever see and delete its own rows, never the owner's.
// The test creates its own account and category (a fresh test user has
// none) and removes every row it created, in dependency order, so the
// suite stays idempotent across repeated runs.
//
// Every list row on these pages is an <li> (GlassListRow or a plain <li>
// with the same role) — row-presence checks are scoped to that <li>
// deliberately, not a bare getByText: Radix's Select renders a hidden
// native <select> mirroring its options for form/autofill fallback, so an
// unscoped text match against an account or category name ambiguously
// matches both the visible row and that hidden <option>.

const ACCOUNT_NAME = "E2E Test Account";
const CATEGORY_NAME = "E2E výdavky";
const TRANSACTION_AMOUNT = "50,00";
const COUNTERPARTY = "E2E obchod";
const BUDGET_AMOUNT = "100,00";

function row(page: Page, text: string) {
  return page.locator("li", { hasText: text });
}

/**
 * In dependency order: transactions, then budget and category, then the account (deleteAccount only succeeds once
 * it has zero transactions). Idempotent and run before and after, so an aborted run can't leave the budget behind
 * ("Nastaviť rozpočet" would then read "Upraviť").
 */
async function cleanup(page: Page) {
  await page.goto("/financie/transakcie");
  await expect(page.locator(".motion-safe\\:animate-pulse")).toHaveCount(0);
  while (await row(page, COUNTERPARTY).count()) {
    const before = await row(page, COUNTERPARTY).count();
    await deleteTransactionRow(row(page, COUNTERPARTY).first());
    await expect(row(page, COUNTERPARTY)).toHaveCount(before - 1);
  }

  await page.goto("/financie/rozpocty");
  await expect(page.locator(".motion-safe\\:animate-pulse")).toHaveCount(0);
  const budget = row(page, CATEGORY_NAME).getByRole("button", { name: "Zmazať rozpočet" });
  if (await budget.count()) {
    await budget.first().click();
    await expect(budget).toHaveCount(0);
  }

  await page.goto("/financie/kategorie");
  await expect(page.locator(".motion-safe\\:animate-pulse")).toHaveCount(0);
  while (await row(page, CATEGORY_NAME).count()) {
    const before = await row(page, CATEGORY_NAME).count();
    await row(page, CATEGORY_NAME).first().getByRole("button", { name: "Zmazať kategóriu" }).click();
    await expect(row(page, CATEGORY_NAME)).toHaveCount(before - 1);
  }

  await page.goto("/financie/ucty");
  await expect(page.locator(".motion-safe\\:animate-pulse")).toHaveCount(0);
  while (await row(page, ACCOUNT_NAME).count()) {
    const before = await row(page, ACCOUNT_NAME).count();
    await row(page, ACCOUNT_NAME).first().getByRole("button", { name: "Zmazať účet" }).click();
    await expect(row(page, ACCOUNT_NAME)).toHaveCount(before - 1);
  }
}

test.beforeEach(async ({ page }) => {
  await cleanup(page);
});

test.afterEach(async ({ page }) => {
  await cleanup(page);
});

test("account → category → expense → budget → Overview reflects it", async ({ page }) => {
  await page.goto("/financie/ucty");
  await page.getByRole("button", { name: "Nový účet" }).click();
  await page.getByLabel("Názov").fill(ACCOUNT_NAME);
  await page.getByLabel("Počiatočný zostatok").fill("0");
  await page.getByRole("button", { name: "Vytvoriť účet" }).click();
  await expect(row(page, ACCOUNT_NAME)).toBeVisible();

  // The categories page defaults to the Výdavky tab, so the new category is created as an expense category.
  await page.goto("/financie/kategorie");
  await page.getByRole("button", { name: "Nová kategória" }).click();
  await page.getByLabel("Názov").fill(CATEGORY_NAME);
  await page.getByRole("button", { name: "Vytvoriť kategóriu" }).click();
  await expect(row(page, CATEGORY_NAME)).toBeVisible();

  // "Nová transakcia" opens quick entry (F6 QE); Výdavok is its default, matching the expense category.
  // Scoped to the page: the topbar "+" has the same name.
  await page.goto("/financie/transakcie");
  await page.getByRole("main").getByRole("button", { name: "Nová transakcia" }).click();
  const dialog = page.getByRole("dialog", { name: "Nová transakcia" });
  await dialog.getByLabel("Suma").fill(TRANSACTION_AMOUNT);
  await dialog.getByLabel("Kde / za čo").fill(COUNTERPARTY);
  await dialog.getByLabel("Kategória").click();
  await page.getByRole("option", { name: CATEGORY_NAME }).click();
  await dialog.getByLabel("Účet").click();
  await page.getByRole("option", { name: ACCOUNT_NAME }).click();
  await dialog.getByRole("button", { name: "Uložiť" }).click();
  await expect(dialog.getByText("Zapísané teraz")).toBeVisible();
  await dialog.getByRole("button", { name: "Hotovo" }).click();
  await expect(row(page, COUNTERPARTY)).toBeVisible();

  await page.goto("/financie/rozpocty");
  await row(page, CATEGORY_NAME).getByRole("button", { name: "Nastaviť rozpočet" }).click();
  await page.getByLabel("Limit").fill(BUDGET_AMOUNT);
  await page.getByRole("button", { name: "Uložiť rozpočet" }).click();
  await expect(page.getByText(/Blíži sa limit|V poriadku|Takmer vyčerpaný|Prekročené/)).toBeVisible();

  // `next dev` + Cache Components can serve a stale PPR shell for a route
  // visited for the first time right after a mutation elsewhere — verified
  // dev-only (a production build always reflects the fresh data on first
  // navigation); reload once to force a fresh render rather than chase a
  // dev-server caching quirk the shipped app never exhibits.
  await page.goto("/");
  await page.reload();
  // Scoped to the month card: net worth shows the same amount as −50,00 € (its figure is in the HTML at once).
  // The nearest wrapper of the heading that also holds the figure = the card itself.
  const monthCard = page
    .getByRole("heading", { name: "Financie tento mesiac" })
    .locator("xpath=ancestor::div[.//p[contains(@class, 'text-3xl')]][1]");
  await expect(monthCard.getByText(new RegExp(`^${TRANSACTION_AMOUNT}`))).toBeVisible();
});
