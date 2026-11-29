import { expect, test, type Page } from "@playwright/test";

// F6 A5 — savings goals, as the dedicated e2e test user (never the owner).
// Creates its own accounts and goal, removes everything after. Rows are
// scoped to <li> for the same reason as finance-flow.spec.ts.

const CHECKING = "E2E Sporenie bežný";
const SAVINGS = "E2E Sporenie sporiaci";
const LIFE_GOAL = "E2E Životná rezerva";
const SAVINGS_GOAL = "E2E Rezerva";
const TRANSFER_LABEL = `Sporenie: ${SAVINGS_GOAL}`;

function row(page: Page, text: string) {
  return page.locator("li", { hasText: text });
}

/** Data sections stream in under <Suspense> — counting rows before they arrive counts zero. */
async function settled(page: Page) {
  await expect(page.locator(".motion-safe\\:animate-pulse")).toHaveCount(0);
}

function card(page: Page) {
  return page.locator("li", { has: page.getByRole("button", { name: SAVINGS_GOAL, exact: true }) });
}

async function createAccount(page: Page, name: string, type: string) {
  await page.goto("/financie/ucty");
  await page.getByRole("button", { name: "Nový účet" }).click();
  await page.getByLabel("Názov").fill(name);
  await page.getByLabel("Typ účtu").click();
  await page.getByRole("option", { name: type }).click();
  await page.getByLabel("Počiatočný zostatok").fill("0");
  await page.getByRole("button", { name: "Vytvoriť účet" }).click();
  await expect(row(page, name)).toBeVisible();
}

async function cleanup(page: Page) {
  // Every goal of that name, reached ones included (an aborted run can leave several).
  await page.goto("/financie/sporenie");
  await expect(page.getByRole("button", { name: "Nový cieľ" })).toBeVisible();
  const goalButtons = page.getByRole("button", { name: SAVINGS_GOAL, exact: true });
  for (;;) {
    const reached = page.getByRole("button", { name: /Dosiahnuté/ });
    if ((await reached.count()) && (await reached.getAttribute("aria-expanded")) === "false") await reached.click();
    const count = await goalButtons.count();
    if (count === 0) break;
    await goalButtons.first().click();
    await page.getByRole("button", { name: "Zmazať cieľ" }).click();
    await page.getByRole("button", { name: "Naozaj? Prevody ostanú" }).click();
    // While the sheet is open Radix aria-hides the page, so the role count reads 0 at once —
    // wait for the delete to close it, or navigating away cancels the request mid-flight.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(goalButtons).toHaveCount(count - 1);
  }

  // Deleting the goal keeps its transfers (money really moved) — remove them here.
  await page.goto("/financie/transakcie");
  await settled(page);
  while ((await row(page, TRANSFER_LABEL).count()) > 0) {
    const before = await row(page, TRANSFER_LABEL).count();
    await row(page, TRANSFER_LABEL).first().getByRole("button", { name: "Zmazať prevod" }).click();
    await expect(row(page, TRANSFER_LABEL)).toHaveCount(before - 2);
  }

  await page.goto("/ciele");
  await settled(page);
  while (await row(page, LIFE_GOAL).count()) {
    const before = await row(page, LIFE_GOAL).count();
    await row(page, LIFE_GOAL).first().click();
    await page.getByRole("button", { name: "Upraviť cieľ" }).click();
    await page.getByRole("button", { name: "Zmazať" }).click();
    await page.getByRole("button", { name: "Naozaj zmazať?" }).click();
    await expect(row(page, LIFE_GOAL)).toHaveCount(before - 1);
  }

  await page.goto("/financie/ucty");
  await settled(page);
  for (const name of [CHECKING, SAVINGS]) {
    while (await row(page, name).count()) {
      const before = await row(page, name).count();
      await row(page, name).first().getByRole("button", { name: "Zmazať účet" }).click();
      await expect(row(page, name)).toHaveCount(before - 1);
    }
  }
}

test.beforeEach(async ({ page }) => {
  await cleanup(page); // idempotent against an aborted earlier run
  await createAccount(page, CHECKING, "Bežný účet");
  await createAccount(page, SAVINGS, "Sporiaci účet");

  await page.goto("/ciele");
  await page.getByRole("button", { name: "Nový cieľ" }).click();
  await page.getByLabel("Názov").fill(LIFE_GOAL);
  await page.getByRole("button", { name: "Vytvoriť cieľ" }).click();
  await expect(row(page, LIFE_GOAL)).toHaveCount(1);
});

test.afterEach(async ({ page }) => {
  await cleanup(page);
});

test("goal → deposit with transfer → withdrawal → delete removes the transfer → reached", async ({ page }) => {
  // --- Create the goal: own account, linked to the life goal, an icon picked ---
  await page.goto("/financie/sporenie");
  await page.getByRole("button", { name: "Nový cieľ" }).click();
  const form = page.getByRole("dialog", { name: "Nový sporiaci cieľ" });
  await form.getByLabel("Názov").fill(SAVINGS_GOAL);
  await form.getByRole("radio", { name: "Rezerva" }).click();
  await form.getByLabel("Cieľová suma").fill("1000");
  await form.getByText("Na samostatnom účte").click();
  await form.getByRole("combobox", { name: "Účet" }).click();
  await page.getByRole("option", { name: SAVINGS }).click();
  await form.getByLabel("Prepojiť s cieľom (voliteľné)").click();
  await page.getByRole("option", { name: LIFE_GOAL }).click();
  await form.getByRole("button", { name: "Vytvoriť cieľ" }).click();
  await expect(card(page)).toContainText("0,00 € z 1 000,00 €");
  await expect(card(page)).toContainText(`Na účte ${SAVINGS}`);

  // --- Deposit 400 with a transfer from the checking account ---
  await card(page).getByRole("button", { name: `Vklad — ${SAVINGS_GOAL}` }).click();
  const contribution = page.getByRole("dialog", { name: `Vklad — ${SAVINGS_GOAL}` });
  await contribution.getByLabel("Suma").fill("400");
  await expect(contribution.getByRole("checkbox", { name: /Zapísať aj ako prevod/ })).toBeChecked();
  await contribution.getByLabel("Z účtu").click();
  await page.getByRole("option", { name: CHECKING }).click();
  await contribution.getByRole("button", { name: "Zapísať vklad" }).click();
  await expect(card(page)).toContainText("400,00 € z 1 000,00 €");

  // Both legs are in transactions, and the linked life goal shows the savings progress.
  await page.goto("/financie/transakcie");
  await expect(row(page, TRANSFER_LABEL)).toHaveCount(2);
  await page.goto("/ciele");
  await expect(row(page, LIFE_GOAL).getByRole("img", { name: "Progres 40 %" })).toBeVisible();

  // --- Withdraw 100 without a transfer ---
  await page.goto("/financie/sporenie");
  await card(page).getByRole("button", { name: `Výber — ${SAVINGS_GOAL}` }).click();
  const withdrawal = page.getByRole("dialog", { name: `Výber — ${SAVINGS_GOAL}` });
  await withdrawal.getByLabel("Suma").fill("100");
  await withdrawal.getByRole("checkbox", { name: /Zapísať aj ako prevod/ }).click();
  await withdrawal.getByRole("button", { name: "Zapísať výber" }).click();
  await expect(card(page)).toContainText("300,00 € z 1 000,00 €");

  // --- Deleting the 400 deposit removes its transfer (both legs); the confirm says so ---
  await page.getByRole("button", { name: SAVINGS_GOAL, exact: true }).click();
  const deposit = page.locator("li", { hasText: "+400,00 €" });
  await deposit.getByRole("button", { name: "Zmazať" }).click();
  await deposit.getByRole("button", { name: "Zmazať aj prevod?" }).click();
  await expect(deposit).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(card(page)).toContainText("0,00 € z 1 000,00 €");
  await page.goto("/financie/transakcie");
  await expect(row(page, TRANSFER_LABEL)).toHaveCount(0);

  // --- Reaching the target moves the goal to "Dosiahnuté" ---
  await page.goto("/financie/sporenie");
  await card(page).getByRole("button", { name: `Vklad — ${SAVINGS_GOAL}` }).click();
  await contribution.getByLabel("Suma").fill("1100");
  await contribution.getByRole("checkbox", { name: /Zapísať aj ako prevod/ }).click();
  await contribution.getByRole("button", { name: "Zapísať vklad" }).click();
  await expect(page.getByRole("button", { name: SAVINGS_GOAL, exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Dosiahnuté · 1/ }).click();
  await expect(card(page)).toContainText("Dosiahnuté");
});

test("phone: the contribution form opens as a bottom sheet", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/financie/sporenie");
  await page.getByRole("button", { name: "Nový cieľ" }).click();
  const form = page.getByRole("dialog", { name: "Nový sporiaci cieľ" });
  await form.getByLabel("Názov").fill(SAVINGS_GOAL);
  await form.getByLabel("Cieľová suma").fill("500");
  await form.getByRole("button", { name: "Vytvoriť cieľ" }).click();
  await card(page).getByRole("button", { name: `Vklad — ${SAVINGS_GOAL}` }).click();
  const sheet = page.getByRole("dialog", { name: `Vklad — ${SAVINGS_GOAL}` });
  await expect(sheet.getByLabel("Suma")).toBeFocused();
  // A bottom sheet: anchored to the bottom edge of the viewport.
  const box = await sheet.boundingBox();
  expect(Math.round(box!.y + box!.height)).toBe(780);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});
