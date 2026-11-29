import { expect, test, type Browser } from "@playwright/test";

import { freshTotp } from "./totp";

// F5.5 MFA: the e2e user has a TOTP factor (scripts/enroll-e2e-totp.mts), so
// the password alone must stop at the code step — for every app URL — and
// only a correct code gets in. Each test signs in from a fresh context: the
// shared storageState session is already aal2.

async function signInWithPasswordOnly(browser: Browser) {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  await page.goto("/prihlasenie");
  await page.getByLabel("Email").fill(process.env.E2E_EMAIL!);
  await page.getByLabel("Heslo").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Prihlásiť sa" }).click();
  await expect(page).toHaveURL("/prihlasenie/overenie");
  return { context, page };
}

test("the password alone stops at the code step", async ({ browser }) => {
  const { context, page } = await signInWithPasswordOnly(browser);

  await expect(page.getByRole("heading", { name: "Overenie" })).toBeVisible();
  // proxy.ts and the AuthGate both hold an aal1 session here — even /prihlasenie itself.
  for (const path of ["/", "/financie", "/kalendar", "/zabezpecenie", "/prihlasenie"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL("/prihlasenie/overenie");
  }
  // Setup is only for accounts without a factor.
  await page.goto("/prihlasenie/nastavenie");
  await expect(page).toHaveURL("/prihlasenie/overenie");

  await context.close();
});

test("without a session the second-step pages send you to sign in", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  for (const path of ["/prihlasenie/overenie", "/prihlasenie/nastavenie", "/zabezpecenie"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL("/prihlasenie");
  }
  await context.close();
});

test("a full session skips the sign-in pages", async ({ page }) => {
  for (const path of ["/prihlasenie", "/prihlasenie/overenie"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL("/");
  }
  // Has a factor already — the setup flow is for first-time users only.
  await page.goto("/prihlasenie/nastavenie");
  await expect(page).toHaveURL("/zabezpecenie");
});

test("a wrong code gets a generic message, the right one gets in", async ({ browser }) => {
  const { context, page } = await signInWithPasswordOnly(browser);
  const current = await freshTotp(process.env.E2E_TOTP_SECRET!);
  const wrong = String((Number(current) + 500_000) % 1_000_000).padStart(6, "0");

  await page.getByLabel("Kód z aplikácie").fill(wrong);
  await page.getByRole("button", { name: "Overiť" }).click();
  await expect(page.locator("#totp-code-error")).toHaveText("Kód nesedí alebo vypršal.");
  await expect(page).toHaveURL("/prihlasenie/overenie");

  await page.getByLabel("Kód z aplikácie").fill("12a");
  await page.getByRole("button", { name: "Overiť" }).click();
  await expect(page.locator("#totp-code-error")).toHaveText("Zadaj 6-miestny kód z aplikácie.");

  // Generated right before use — the steps above can outlast a 30 s window on a cold dev server.
  await page.getByLabel("Kód z aplikácie").fill(await freshTotp(process.env.E2E_TOTP_SECRET!));
  await page.getByRole("button", { name: "Overiť" }).click();
  await expect(page).toHaveURL("/");

  await page.goto("/zabezpecenie");
  await expect(page.getByRole("heading", { name: "Overovanie kódom" })).toBeVisible();
  await expect(page.getByText("e2e", { exact: true })).toBeVisible();
  // Not clicked: it would also sign out the shared storageState session.
  await expect(page.getByRole("button", { name: "Odhlásiť ostatné zariadenia" })).toBeEnabled();

  await context.close();
});
