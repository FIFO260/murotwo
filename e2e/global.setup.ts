import { expect, test as setup } from "@playwright/test";

import { assertNotProdSupabase } from "./prod-guard";
import { freshTotp } from "./totp";

/**
 * Logs in once as the dedicated e2e test user — password, then the TOTP
 * code when the user has a factor — and saves the session for every e2e
 * spec to reuse (via playwright.config.ts's storageState). The
 * guard below is the actual safety boundary: it refuses to run at all if
 * E2E_EMAIL matches OWNER_EMAIL, so a misconfigured .env.local can never
 * run these tests — including their destructive cleanup — against the owner's
 * real account — and, since F7, assertNotProdSupabase refuses the production
 * project altogether (e2e lives in life-dashboard-dev).
 */
setup("authenticate as the dedicated e2e test user", async ({ page }) => {
  assertNotProdSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL);

  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  const ownerEmail = process.env.OWNER_EMAIL;

  if (!email || !password) {
    throw new Error("E2E_EMAIL and E2E_PASSWORD must be set in .env.local — see .env.example.");
  }
  if (!ownerEmail) {
    throw new Error("OWNER_EMAIL must be set in .env.local — see .env.example.");
  }
  if (email === ownerEmail) {
    throw new Error(
      "E2E_EMAIL matches OWNER_EMAIL — e2e tests must never run under the real account. Create a dedicated test user and point E2E_EMAIL at it instead.",
    );
  }

  await page.goto("/prihlasenie");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Heslo").fill(password);
  await page.getByRole("button", { name: "Prihlásiť sa" }).click();

  // With a TOTP factor (plan F5.5) the password leads to the code step.
  await page.waitForURL((url) => url.pathname === "/" || url.pathname === "/prihlasenie/overenie");
  if (new URL(page.url()).pathname === "/prihlasenie/overenie") {
    const secret = process.env.E2E_TOTP_SECRET;
    if (!secret) {
      throw new Error(
        "The e2e user has a TOTP factor but E2E_TOTP_SECRET is missing — run `node scripts/enroll-e2e-totp.mts`.",
      );
    }
    await page.getByLabel("Kód z aplikácie").fill(await freshTotp(secret));
    await page.getByRole("button", { name: "Overiť" }).click();
  }
  await expect(page).toHaveURL("/");

  await page.context().storageState({ path: "e2e/.auth/state.json" });
});
