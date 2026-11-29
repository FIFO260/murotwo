import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { freshTotp } from "./totp";

// F7 block J against dev: EODHD at most once a day per symbol, remembered in the database. The first test
// spends no call at all; the second spends exactly one of the free plan's 20 a day (and skips without a key).

const PREFIX = "E2E ceny";

async function adminSession() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.signInWithPassword({
    email: process.env.E2E_EMAIL!,
    password: process.env.E2E_PASSWORD!,
  });
  expect(error).toBeNull();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = await supabase.auth.mfa.challengeAndVerify({
    factorId: factors!.totp[0].id,
    code: await freshTotp(process.env.E2E_TOTP_SECRET!),
  });
  expect(verified.error).toBeNull();
  return { supabase, userId: data.user!.id };
}

type Admin = Awaited<ReturnType<typeof adminSession>>;

/** A day the way the app counts it (Europe/Bratislava), as YYYY-MM-DD — never toISOString (UTC). */
function dayInBratislava(daysAgo = 0) {
  const instant = new Date(Date.now() - daysAgo * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bratislava" }).format(instant);
}

async function createEtf(admin: Admin, symbol: string, providerId: string) {
  const { data, error } = await admin.supabase
    .from("assets")
    .insert({
      user_id: admin.userId,
      symbol,
      name: `${PREFIX} ${symbol}`,
      kind: "etf",
      currency: "EUR",
      price_provider: "eodhd",
      provider_id: providerId,
    })
    .select("id")
    .single();
  expect(error).toBeNull();
  return data!.id as string;
}

async function assetState(admin: Admin, id: string) {
  const [{ data: asset }, { count }] = await Promise.all([
    admin.supabase.from("assets").select("prices_checked_on, price_check_error, updated_at").eq("id", id).single(),
    admin.supabase.from("asset_prices").select("id", { count: "exact", head: true }).eq("asset_id", id),
  ]);
  return { ...asset!, prices: count ?? 0 };
}

async function openAndSettle(page: Page, path: string) {
  await page.goto(path);
  // Let the on-open refresh (a Server Action) finish before looking at the database.
  await page.waitForLoadState("load");
  await page.waitForTimeout(2500);
}

let admin: Admin;

test.beforeAll(async () => {
  admin = await adminSession();
});

test.afterEach(async () => {
  // Prices go with the asset (FK cascade).
  await admin.supabase.from("assets").delete().like("name", `${PREFIX}%`);
});

test("an asset already checked today isn't asked again — on Prehľad, Investície or Obnoviť ceny", async ({ page }) => {
  const today = dayInBratislava();
  const id = await createEtf(admin, "E2EHOL", "E2EHOL.XETRA");
  // A holiday: the newest close is a week old, but today's check already happened.
  await admin.supabase.from("asset_prices").insert({
    user_id: admin.userId,
    asset_id: id,
    date: dayInBratislava(7),
    close: "100",
    currency: "EUR",
    source: "eodhd",
  });
  await admin.supabase.from("assets").update({ prices_checked_on: today }).eq("id", id);
  const before = await assetState(admin, id);

  await openAndSettle(page, "/");
  await openAndSettle(page, "/financie/investicie");
  const refresh = page.getByRole("button", { name: "Obnoviť ceny" });
  if (await refresh.count()) {
    await refresh.click();
    await page.waitForTimeout(2500);
  }

  const after = await assetState(admin, id);
  expect(after.prices).toBe(1);
  expect(after.updated_at).toBe(before.updated_at);
  expect(after.prices_checked_on).toBe(today);
});

test("a new ETF gets its history on the first visit, and nothing more the same day", async ({ page }) => {
  test.skip(!process.env.EODHD_API_KEY, "no EODHD key in .env.local");
  test.setTimeout(90_000);
  const today = dayInBratislava();
  const id = await createEtf(admin, "VWCE", "VWCE.XETRA");

  await openAndSettle(page, "/");
  await expect.poll(async () => (await assetState(admin, id)).prices_checked_on, { timeout: 20_000 }).toBe(today);
  const first = await assetState(admin, id);
  expect(first.price_check_error).toBeNull();
  expect(first.prices).toBeGreaterThan(100); // about a year of trading days

  await openAndSettle(page, "/");
  await openAndSettle(page, "/financie/investicie");
  const second = await assetState(admin, id);
  expect(second.updated_at).toBe(first.updated_at);
  expect(second.prices).toBe(first.prices);
  // The card shows a value from real closes, and no "prices aren't refreshing" note.
  await openAndSettle(page, "/");
  await expect(page.getByText(/Kľúč EODHD nefunguje|chýba kľúč EODHD|limit EODHD/)).toHaveCount(0);
});
