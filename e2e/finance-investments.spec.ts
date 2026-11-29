import { expect, test, type Page } from "@playwright/test";
import { deleteTransactionRow } from "./transactions";

// F6 A7 — investments, as the dedicated e2e test user (never the owner). Manual
// prices only (no EODHD call from tests). Creates its own accounts and assets,
// removes everything after. Rows are scoped to <li> like finance-flow.spec.ts.

const BROKER = "E2E XTB";
const BANK = "E2E Invest bežný";
const ETF = "E2ETF";
const PORTU = "E2E Portu";

function row(page: Page, text: string) {
  return page.locator("li", { hasText: text });
}

/** Data sections stream in under <Suspense> — counting rows before they arrive counts zero. */
async function settled(page: Page) {
  await expect(page.locator(".motion-safe\\:animate-pulse")).toHaveCount(0);
}

function assetButton(page: Page, name: RegExp) {
  return page.getByRole("button", { name });
}

const E2E_ASSET = /^(E2ETF|E2E PORTU)\b/;

async function expandAll(page: Page) {
  for (const label of [/^Predané/, /^Archivované/]) {
    const toggle = page.getByRole("button", { name: label });
    if ((await toggle.count()) && (await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
  }
}

async function cleanup(page: Page) {
  await page.goto("/financie/investicie");
  await expect(page.getByRole("button", { name: "Nové aktívum" })).toBeVisible();
  await settled(page);
  for (;;) {
    await expandAll(page);
    const count = await assetButton(page, E2E_ASSET).count();
    if (count === 0) break;
    await assetButton(page, E2E_ASSET).first().click();
    const sheet = page.getByRole("dialog");
    // Trades newest first — a sale goes before the buy it relies on.
    while ((await sheet.getByRole("button", { name: "Zmazať", exact: true }).count()) > 0) {
      const before = await sheet.getByRole("button", { name: "Zmazať", exact: true }).count();
      await sheet.getByRole("button", { name: "Zmazať", exact: true }).first().click();
      await sheet.getByRole("button", { name: /^(Zmazať aj transakciu\?|Naozaj zmazať\?)$/ }).first().click();
      await expect(sheet.getByRole("button", { name: "Zmazať", exact: true })).toHaveCount(before - 1);
    }
    await sheet.getByRole("button", { name: "Zmazať aktívum" }).click();
    await sheet.getByRole("button", { name: "Naozaj zmazať?" }).click();
    // Radix aria-hides the page while the sheet is open — wait for it to close (see finance-savings.spec.ts).
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(assetButton(page, E2E_ASSET)).toHaveCount(count - 1);
  }

  await page.goto("/financie/transakcie");
  await settled(page);
  for (const label of [ETF, "E2E PORTU"]) {
    while ((await row(page, label).count()) > 0) {
      const before = await row(page, label).count();
      await deleteTransactionRow(row(page, label).first());
      await expect(row(page, label)).toHaveCount(before - 1);
    }
  }

  await page.goto("/financie/ucty");
  await settled(page);
  for (const name of [BROKER, BANK]) {
    while (await row(page, name).count()) {
      const before = await row(page, name).count();
      await row(page, name).first().getByRole("button", { name: "Zmazať účet" }).click();
      await expect(row(page, name)).toHaveCount(before - 1);
    }
  }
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

test.beforeEach(async ({ page }) => {
  await cleanup(page); // idempotent against an aborted earlier run
  await createAccount(page, BROKER, "Investičný účet");
  await createAccount(page, BANK, "Bežný účet");
});

test.afterEach(async ({ page }) => {
  await cleanup(page);
});

test("opening position → manual price → oversell refused → sell keeps realised gain → delete the sale", async ({ page }) => {
  // --- An ETF already held: 10 pieces at 100 €, broker account E2E XTB ---
  await page.goto("/financie/investicie");
  await page.getByRole("button", { name: "Nové aktívum" }).click();
  const form = page.getByRole("dialog", { name: "Nové aktívum" });
  await form.getByLabel("Symbol", { exact: true }).fill(ETF);
  await form.getByLabel("Názov").fill("E2E ETF");
  await form.getByRole("combobox", { name: "Broker (účet)" }).click();
  await page.getByRole("option", { name: BROKER }).click();
  const automatic = form.getByRole("checkbox", { name: /Ceny automaticky/ });
  if (await automatic.isChecked()) await automatic.click();
  await form.getByLabel("Kusy").fill("10");
  await form.getByLabel("Priemerná cena (EUR)").fill("100");
  await form.getByRole("button", { name: "Pridať aktívum" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const position = page.locator("li", { has: assetButton(page, /^E2ETF/) });
  await expect(position).toContainText("10 ks");
  await expect(position).toContainText("1 000,00 €");
  await expect(position).toContainText("Bez ceny");

  // --- Manual price 120 € → value 1 200 €, +200 € ---
  await assetButton(page, /^E2ETF/).click();
  await page.getByRole("button", { name: "Zadať cenu ručne" }).click();
  await page.getByRole("dialog", { name: `Cena — ${ETF}` }).getByLabel("Cena za kus (EUR)").fill("120");
  await page.getByRole("button", { name: "Uložiť cenu" }).click();
  await expect(page.getByRole("dialog", { name: `Cena — ${ETF}` })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(position).toContainText("1 200,00 €");
  await expect(position).toContainText("+200,00 €");

  // --- Selling more than held is refused ---
  await page.getByRole("button", { name: "Nový obchod" }).click();
  const trade = page.getByRole("dialog", { name: "Nový obchod" });
  await trade.getByRole("button", { name: "Predaj" }).click();
  await trade.getByLabel("Kusy").fill("15");
  await trade.getByLabel("Cena za kus (EUR)").fill("130");
  await trade.getByRole("button", { name: "Zapísať" }).click();
  await expect(trade.getByRole("alert")).toHaveText("Držíš len 10 ks.");

  // --- Sell all 10 at 130 € to the broker account → "Predané", realised +300 € stays in the total ---
  await trade.getByLabel("Kusy").fill("10");
  await expect(trade.getByRole("checkbox", { name: "Pripísať na účet" })).toBeChecked();
  await trade.getByRole("button", { name: "Zapísať" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(position).toHaveCount(0);
  await page.getByRole("button", { name: /^Predané · 1/ }).click();
  await expect(page.locator("li", { has: assetButton(page, /^E2ETF/) })).toContainText("+300,00 €");
  await expect(page.locator("p", { hasText: "zisk spolu" })).toContainText("+300,00 €");

  // The sale landed on the broker account in the "Investície" category.
  await page.goto("/financie/transakcie");
  await expect(row(page, ETF)).toHaveCount(1);
  await expect(row(page, ETF)).toContainText("1 300,00");

  // --- Deleting the sale removes its transaction; the position is back ---
  await page.goto("/financie/investicie");
  await page.getByRole("button", { name: /^Predané/ }).click();
  await assetButton(page, /^E2ETF/).click();
  const sale = page.getByRole("dialog").locator("li", { hasText: "Predaj" });
  await sale.getByRole("button", { name: "Zmazať" }).click();
  await sale.getByRole("button", { name: "Zmazať aj transakciu?" }).click();
  await expect(sale).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("li", { has: assetButton(page, /^E2ETF/) })).toContainText("10 ks");
  await page.goto("/financie/transakcie");
  await expect(row(page, ETF)).toHaveCount(0);
});

test("managed portfolio: opening value, contribution from an account counts at once", async ({ page }) => {
  await page.goto("/financie/investicie");
  await page.getByRole("button", { name: "Nové aktívum" }).click();
  const form = page.getByRole("dialog", { name: "Nové aktívum" });
  await form.getByRole("button", { name: "Spravované" }).click();
  await form.getByLabel("Názov").fill(PORTU);
  await form.getByRole("combobox", { name: "Vklady z účtu" }).click();
  await page.getByRole("option", { name: BANK }).click();
  await form.getByLabel("Hodnota").fill("1100");
  await form.getByLabel("Vložené spolu").fill("1000");
  await form.getByRole("button", { name: "Pridať aktívum" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const position = page.locator("li", { has: assetButton(page, /^E2E PORTU/) });
  await expect(position).toContainText("1 100,00 €");
  await expect(position).toContainText("+100,00 €");

  await assetButton(page, /^E2E PORTU/).click();
  await page.getByRole("button", { name: "Vklad", exact: true }).click();
  const contribution = page.getByRole("dialog", { name: `Vklad — ${PORTU}` });
  await contribution.getByLabel("Suma").fill("200");
  await expect(contribution.getByRole("checkbox", { name: "Odpísať z účtu" })).toBeChecked();
  await contribution.getByRole("button", { name: "Zapísať" }).click();
  await expect(contribution).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(position).toContainText("1 300,00 €");
  await expect(position).toContainText("+100,00 €");

  await page.goto("/financie/transakcie");
  await expect(row(page, "E2E PORTU")).toHaveCount(1);
});
