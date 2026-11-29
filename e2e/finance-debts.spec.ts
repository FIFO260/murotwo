import { expect, test, type Page } from "@playwright/test";

import { bratislavaISODate } from "./dates";
import { deleteTransactionRow } from "./transactions";

// F6 A6 — debts, as the dedicated e2e test user (never the owner). Creates its
// own account, person and debt, removes everything after. Rows are scoped to
// <li> for the same reason as finance-flow.spec.ts.

const ACCOUNT = "E2E Dlhy bežný";
const PERSON = "E2E Peter";
const DESCRIPTION = "E2E pôžička";

function row(page: Page, text: string) {
  return page.locator("li", { hasText: text });
}

/** Data sections stream in under <Suspense> — counting rows before they arrive counts zero. */
async function settled(page: Page) {
  await expect(page.locator(".motion-safe\\:animate-pulse")).toHaveCount(0);
}

function debtButton(page: Page) {
  return page.getByRole("button", { name: new RegExp(`^${PERSON} ·`) });
}

async function cleanup(page: Page) {
  await page.goto("/financie/dlhy");
  await expect(page.getByRole("button", { name: "Nový dlh" })).toBeVisible();
  await settled(page);
  for (;;) {
    const closed = page.getByRole("button", { name: /^Vyrovnané/ });
    if ((await closed.count()) && (await closed.getAttribute("aria-expanded")) === "false") await closed.click();
    const count = await debtButton(page).count();
    if (count === 0) break;
    await debtButton(page).first().click();
    await page.getByRole("button", { name: "Zmazať dlh" }).click();
    await page.getByRole("button", { name: /^Naozaj/ }).click();
    // Radix aria-hides the page while the sheet is open — wait for it to close (see finance-savings.spec.ts).
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(debtButton(page)).toHaveCount(count - 1);
  }

  const idle = page.getByRole("button", { name: /^Osoby bez dlhov/ });
  if (await idle.count()) {
    if ((await idle.getAttribute("aria-expanded")) === "false") await idle.click();
    const person = row(page, PERSON);
    if (await person.count()) {
      await person.getByRole("button", { name: "Zmazať osobu" }).click();
      await person.getByRole("button", { name: "Naozaj zmazať?" }).click();
      await expect(person).toHaveCount(0);
    }
  }

  // Deleting a debt keeps its transactions (money really moved) — remove them here.
  await page.goto("/financie/transakcie");
  await settled(page);
  while ((await row(page, PERSON).count()) > 0) {
    const before = await row(page, PERSON).count();
    await deleteTransactionRow(row(page, PERSON).first());
    await expect(row(page, PERSON)).toHaveCount(before - 1);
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
  await cleanup(page); // idempotent against an aborted earlier run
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

test("borrow with a transaction → Overview reminder → repay → delete repayment → settle → delete", async ({ page }) => {
  // --- I owe Peter 80 €, due tomorrow, money came to the account ---
  await page.goto("/financie/dlhy");
  await page.getByRole("button", { name: "Nový dlh" }).click();
  const form = page.getByRole("dialog", { name: "Nový dlh" });
  await form.getByRole("button", { name: "Dlžím" }).click();
  await form.getByLabel("Osoba").fill(PERSON);
  await form.getByLabel("Suma").fill("80");
  await form.getByLabel("Splatné (voliteľné)").fill(bratislavaISODate(1));
  await form.getByLabel("Za čo (voliteľné)").fill(DESCRIPTION);
  await form.getByRole("checkbox", { name: /Zapísať aj ako transakciu/ }).click();
  await form.getByRole("combobox", { name: "Účet" }).click();
  await page.getByRole("option", { name: ACCOUNT }).click();
  await form.getByRole("button", { name: "Zapísať dlh" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const debt = page.locator("li", { has: debtButton(page) });
  await expect(debt).toContainText("80,00 €");
  await expect(debt).toContainText("Splatné o 1 deň");

  // The money came in as a transaction (category "Dlhy", left out of the monthly summary — unit-tested).
  await page.goto("/financie/transakcie");
  await expect(row(page, PERSON)).toHaveCount(1);
  await expect(row(page, PERSON)).toContainText("80,00");

  // Overview reminds me — only debts I owe.
  await page.goto("/");
  await expect(page.getByText(`Dlh: ${PERSON} · ${DESCRIPTION}`)).toBeVisible();

  // --- Repay 30 € from the account ---
  await page.goto("/financie/dlhy");
  await debt.getByRole("button", { name: /^Splátka —/ }).click();
  const payment = page.getByRole("dialog", { name: `Splátka — ${PERSON}` });
  await expect(payment.getByLabel("Suma")).toHaveValue("80,00");
  await payment.getByLabel("Suma").fill("30");
  await payment.getByRole("checkbox", { name: /Zapísať aj ako transakciu/ }).click();
  await payment.getByRole("button", { name: "Zapísať splátku" }).click();
  await expect(debt).toContainText("50,00 € z 80,00 €");
  await page.goto("/financie/transakcie");
  await expect(row(page, PERSON)).toHaveCount(2);

  // --- Deleting the repayment removes its transaction too; the confirm says so ---
  await page.goto("/financie/dlhy");
  await debtButton(page).click();
  const repayment = page.locator("li", { hasText: "aj v transakciách" });
  await repayment.getByRole("button", { name: "Zmazať" }).click();
  await repayment.getByRole("button", { name: "Zmazať aj transakciu?" }).click();
  await expect(repayment).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(debt).toContainText("80,00 €");
  await page.goto("/financie/transakcie");
  await expect(row(page, PERSON)).toHaveCount(1);

  // --- A full repayment (the default amount) settles it ---
  await page.goto("/financie/dlhy");
  await debt.getByRole("button", { name: /^Splátka —/ }).click();
  await payment.getByRole("button", { name: "Zapísať splátku" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(debtButton(page)).toHaveCount(0);
  await page.getByRole("button", { name: /^Vyrovnané · 1/ }).click();
  await expect(debtButton(page)).toHaveCount(1);
  await page.goto("/");
  await expect(page.getByText(`Dlh: ${PERSON} · ${DESCRIPTION}`)).toHaveCount(0);

  // --- Delete the debt (its transaction stays), then the person, now without debts ---
  await page.goto("/financie/dlhy");
  await page.getByRole("button", { name: /^Vyrovnané/ }).click();
  await debtButton(page).click();
  await page.getByRole("button", { name: "Zmazať dlh" }).click();
  await page.getByRole("button", { name: "Naozaj? Transakcie ostanú" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: /^Osoby bez dlhov/ }).click();
  await row(page, PERSON).getByRole("button", { name: "Zmazať osobu" }).click();
  await row(page, PERSON).getByRole("button", { name: "Naozaj zmazať?" }).click();
  await expect(row(page, PERSON)).toHaveCount(0);
});
