import { expect, test, type Page } from "@playwright/test";

// Recurring payments' monthly total (the owner saw "Mesačné fixné náklady 0,00 €" next to an active 650 € payment,
// 25. 11. 2026). As the dedicated e2e test user; creates its own account and payment, removes them after.

const ACCOUNT = "E2E Platby účet";
const PAYMENT = "E2E Nájom";

function row(page: Page, text: string) {
  return page.locator("li", { hasText: text });
}

function total(page: Page) {
  return page.locator("p", { hasText: "Mesačné fixné náklady" }).locator("xpath=following-sibling::p[1]");
}

async function settled(page: Page) {
  await expect(page.locator(".motion-safe\\:animate-pulse")).toHaveCount(0);
}

async function cleanup(page: Page) {
  await page.goto("/financie/platby");
  await expect(page.getByRole("button", { name: "Nová platba" })).toBeVisible();
  await settled(page);
  while (await row(page, PAYMENT).count()) {
    const before = await row(page, PAYMENT).count();
    await row(page, PAYMENT).first().getByRole("button", { name: "Zmazať platbu" }).click();
    await expect(row(page, PAYMENT)).toHaveCount(before - 1);
  }
  await page.goto("/financie/ucty");
  await settled(page);
  while (await row(page, ACCOUNT).count()) {
    const before = await row(page, ACCOUNT).count();
    await row(page, ACCOUNT).first().getByRole("button", { name: "Zmazať účet" }).click();
    await expect(row(page, ACCOUNT)).toHaveCount(before - 1);
  }
}

test.beforeEach(async ({ page }) => {
  await cleanup(page);
  await page.goto("/financie/ucty");
  await page.getByRole("button", { name: "Nový účet" }).click();
  await page.getByLabel("Názov").fill(ACCOUNT);
  await page.getByLabel("Typ účtu").click();
  await page.getByRole("option", { name: "Bežný účet" }).click();
  await page.getByLabel("Počiatočný zostatok").fill("0");
  await page.getByRole("button", { name: "Vytvoriť účet" }).click();
  await expect(row(page, ACCOUNT)).toBeVisible();
});

test.afterEach(async ({ page }) => {
  await cleanup(page);
});

test("the monthly total counts an active payment, survives navigation and drops when switched off", async ({ page }) => {
  await page.goto("/financie/platby");
  await settled(page);
  const before = await total(page).innerText();

  await page.getByRole("button", { name: "Nová platba" }).click();
  await page.getByLabel("Názov").fill(PAYMENT);
  await page.getByLabel("Suma").fill("650");
  await page.getByLabel("Účet").click();
  await page.getByRole("option", { name: ACCOUNT }).click();
  await page.getByRole("button", { name: "Vytvoriť platbu" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The test user has no other payments.
  expect(before).toBe("0,00 €");
  await expect(total(page)).toHaveText("650,00 €");

  // Leave while the count-up may still run, come back by the sub-nav and by reload.
  const nav = page.getByRole("navigation", { name: "Financie" });
  await nav.getByRole("link", { name: "Dlhy" }).click();
  await nav.getByRole("link", { name: "Platby" }).click();
  await expect(total(page)).toHaveText("650,00 €");
  await page.reload();
  await expect(total(page)).toHaveText("650,00 €");

  await row(page, PAYMENT).getByRole("button", { name: "Vypnúť platbu" }).click();
  await expect(total(page)).toHaveText("0,00 €");
});
