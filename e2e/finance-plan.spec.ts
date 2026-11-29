import { expect, test, type Page } from "@playwright/test";
import { deleteTransactionRow } from "./transactions";

// F6 A8 — the plan, as the dedicated e2e test user (never the owner). The plan is
// one per user and has no delete: the test creates it or overwrites it, and
// deleting its targets afterwards empties it (allocations cascade).

const BANK = "E2E Plan bežný";
const GOAL = "E2E Plan rezerva";
const PORTU = "E2E Plan Portu";
const PORTU_SYMBOL = "E2E PLAN PORTU";

function row(page: Page, text: string) {
  return page.locator("li", { hasText: text });
}

async function settled(page: Page) {
  await expect(page.locator(".motion-safe\\:animate-pulse")).toHaveCount(0);
}

async function cleanup(page: Page) {
  await page.goto("/financie/sporenie");
  await expect(page.getByRole("button", { name: "Nový cieľ" })).toBeVisible();
  await settled(page);
  const goalButtons = page.getByRole("button", { name: GOAL, exact: true });
  for (;;) {
    const reached = page.getByRole("button", { name: /Dosiahnuté/ });
    if ((await reached.count()) && (await reached.getAttribute("aria-expanded")) === "false") await reached.click();
    const count = await goalButtons.count();
    if (count === 0) break;
    await goalButtons.first().click();
    await page.getByRole("button", { name: "Zmazať cieľ" }).click();
    await page.getByRole("button", { name: "Naozaj? Prevody ostanú" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(goalButtons).toHaveCount(count - 1);
  }

  await page.goto("/financie/investicie");
  await expect(page.getByRole("button", { name: "Nové aktívum" })).toBeVisible();
  await settled(page);
  const asset = page.getByRole("button", { name: new RegExp(`^${PORTU_SYMBOL}`) });
  while (await asset.count()) {
    const count = await asset.count();
    await asset.first().click();
    const sheet = page.getByRole("dialog");
    while ((await sheet.getByRole("button", { name: "Zmazať", exact: true }).count()) > 0) {
      const before = await sheet.getByRole("button", { name: "Zmazať", exact: true }).count();
      await sheet.getByRole("button", { name: "Zmazať", exact: true }).first().click();
      await sheet.getByRole("button", { name: /^(Zmazať aj transakciu\?|Naozaj zmazať\?)$/ }).first().click();
      await expect(sheet.getByRole("button", { name: "Zmazať", exact: true })).toHaveCount(before - 1);
    }
    await sheet.getByRole("button", { name: "Zmazať aktívum" }).click();
    await sheet.getByRole("button", { name: "Naozaj zmazať?" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(asset).toHaveCount(count - 1);
  }

  await page.goto("/financie/transakcie");
  await settled(page);
  while ((await row(page, PORTU_SYMBOL).count()) > 0) {
    const before = await row(page, PORTU_SYMBOL).count();
    await deleteTransactionRow(row(page, PORTU_SYMBOL).first());
    await expect(row(page, PORTU_SYMBOL)).toHaveCount(before - 1);
  }

  await page.goto("/financie/ucty");
  await settled(page);
  while (await row(page, BANK).count()) {
    const before = await row(page, BANK).count();
    await row(page, BANK).first().getByRole("button", { name: "Zmazať účet" }).click();
    await expect(row(page, BANK)).toHaveCount(before - 1);
  }
}

test.beforeEach(async ({ page }) => {
  await cleanup(page);

  await page.goto("/financie/ucty");
  await page.getByRole("button", { name: "Nový účet" }).click();
  await page.getByLabel("Názov").fill(BANK);
  await page.getByLabel("Typ účtu").click();
  await page.getByRole("option", { name: "Bežný účet" }).click();
  await page.getByLabel("Počiatočný zostatok").fill("0");
  await page.getByRole("button", { name: "Vytvoriť účet" }).click();
  await expect(row(page, BANK)).toBeVisible();

  await page.goto("/financie/sporenie");
  await page.getByRole("button", { name: "Nový cieľ" }).click();
  const goalForm = page.getByRole("dialog", { name: "Nový sporiaci cieľ" });
  await goalForm.getByLabel("Názov").fill(GOAL);
  await goalForm.getByLabel("Cieľová suma").fill("5000");
  await goalForm.getByRole("button", { name: "Vytvoriť cieľ" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.goto("/financie/investicie");
  await page.getByRole("button", { name: "Nové aktívum" }).click();
  const assetForm = page.getByRole("dialog", { name: "Nové aktívum" });
  await assetForm.getByRole("button", { name: "Spravované" }).click();
  await assetForm.getByLabel("Názov").fill(PORTU);
  await assetForm.getByRole("combobox", { name: "Vklady z účtu" }).click();
  await page.getByRole("option", { name: BANK }).click();
  await assetForm.getByRole("button", { name: "Pridať aktívum" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test.afterEach(async ({ page }) => {
  await cleanup(page);
});

test("plan 200 € split 50/50 → prefilled contributions tick both off → a deleted target leaves 50 %", async ({ page }) => {
  await page.goto("/financie/plan");
  await settled(page);
  await page.getByRole("button", { name: /^(Vytvoriť plán|Upraviť plán)$/ }).first().click();
  const form = page.getByRole("dialog", { name: /plán$/ });
  await form.getByLabel("Mesačne").fill("200");
  // Rows left from an earlier run point at deleted targets and aren't shown; start from whatever is there.
  while ((await form.getByRole("button", { name: /^Odobrať/ }).count()) > 1) {
    await form.getByRole("button", { name: /^Odobrať/ }).first().click();
  }
  await form.getByRole("combobox", { name: "Kam — riadok 1" }).click();
  await page.getByRole("option", { name: PORTU }).click();
  await form.getByRole("textbox", { name: `Podiel — ${PORTU}` }).fill("50");
  await form.getByRole("button", { name: "Pridať položku" }).click();
  await form.getByRole("combobox", { name: "Kam — riadok 2" }).click();
  await page.getByRole("option", { name: `${GOAL} (sporenie)` }).click();
  await form.getByRole("textbox", { name: `Podiel — ${GOAL}` }).fill("50");
  await expect(form.getByRole("textbox", { name: `Očakávaný výnos — ${GOAL}` })).toHaveValue("2,5");
  await form.getByRole("button", { name: "Uložiť plán" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await expect(row(page, PORTU)).toContainText("chýba 100,00 €");
  await expect(row(page, GOAL)).toContainText("chýba 100,00 €");

  // --- Portu: the contribution form opens with the missing 100 € ---
  await row(page, PORTU).getByRole("button", { name: `Vklad — ${PORTU}` }).click();
  const contribution = page.getByRole("dialog", { name: `Vklad — ${PORTU}` });
  await expect(contribution.getByLabel("Suma")).toHaveValue("100,00");
  await contribution.getByRole("button", { name: "Zapísať" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(row(page, PORTU)).toContainText("splnené");

  // --- Savings goal: the deposit form opens with the missing 100 € ---
  await row(page, GOAL).getByRole("button", { name: `Vklad — ${GOAL}` }).click();
  const deposit = page.getByRole("dialog", { name: `Vklad — ${GOAL}` });
  await expect(deposit.getByLabel("Suma")).toHaveValue("100,00");
  await deposit.getByRole("button", { name: "Zapísať vklad" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/Všetko splnené/)).toBeVisible();

  // --- Deleting the savings goal drops its share: the plan asks to be fixed ---
  await page.goto("/financie/sporenie");
  await page.getByRole("button", { name: GOAL, exact: true }).click();
  await page.getByRole("button", { name: "Zmazať cieľ" }).click();
  await page.getByRole("button", { name: "Naozaj? Prevody ostanú" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/financie/plan");
  await expect(page.getByRole("status")).toContainText("Plán má len 50 %");
});
