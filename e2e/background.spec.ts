import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { freshTotp } from "./totp";

// F7 block V against dev: a custom background is uploaded through the real
// flow (browser → signed URL → finalize), shows on every page and after a
// reload (the owner's N0 requirement), is deleted again, and the sixth upload is
// refused. Fixtures are the app's own built-in files: the poster (JPEG) and the
// H.264 video (Playwright's Chromium has no HEVC — iPhone .mov is a device test).

const PREFIX = "E2E pozadie";
const PHOTO = "public/videos/ink-violet-poster-v1.jpg";
const VIDEO = "public/videos/ink-violet-720-v1.mp4";

/** An aal2 session straight against the API — only for cleaning up E2E rows and files. */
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

async function removeE2EBackgrounds() {
  const { supabase, userId } = await adminSession();
  const { data: rows } = await supabase.from("backgrounds").select("id").like("name", `${PREFIX}%`);
  if (rows?.length) {
    await supabase.from("backgrounds").delete().in("id", rows.map((row) => row.id));
  }
  // Files of those rows and of any half-finished upload.
  const { data: objects } = await supabase.storage.from("backgrounds").list(userId, { limit: 100 });
  const { data: kept } = await supabase.from("backgrounds").select("id");
  const keptIds = new Set((kept ?? []).map((row) => row.id));
  const stale = (objects ?? []).filter((object) => !keptIds.has(object.name.slice(0, 36)));
  if (stale.length) {
    await supabase.storage.from("backgrounds").remove(stale.map((object) => `${userId}/${object.name}`));
  }
  await supabase.auth.signOut({ scope: "local" });
}

async function openPage(page: Page, path = "/nastavenia") {
  await page.goto(path);
  await page.waitForFunction(() => {
    const control = document.querySelector("main [role='switch'], main [role='radio'], main button");
    return !!control && Object.keys(control).some((key) => key.startsWith("__reactProps"));
  });
}

async function upload(page: Page, file: string, name: string) {
  await page.getByLabel("Súbor pozadia").setInputFiles(file);
  const dialog = page.getByRole("dialog", { name: "Nahrať pozadie" });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await dialog.getByLabel("Názov").fill(name);
  await dialog.getByRole("button", { name: "Nahrať a použiť" }).click();
  await expect(dialog).toBeHidden({ timeout: 60_000 });
}

const layer = (page: Page) => page.locator("body > div.fixed.-z-\\[15\\]");
const gallery = (page: Page) => page.getByRole("radiogroup", { name: "Pozadie" });

test.beforeEach(removeE2EBackgrounds);
test.afterEach(removeE2EBackgrounds);

test("a photo upload becomes the background on every page and after a reload, then is deleted", async ({ page }) => {
  test.setTimeout(120_000);
  const name = `${PREFIX} foto ${Date.now()}`;
  await openPage(page);
  await upload(page, PHOTO, name);

  const tile = gallery(page).getByRole("radio", { name: new RegExp(name) });
  await expect(tile).toHaveAttribute("aria-checked", "true");
  await expect(layer(page).locator("img")).toHaveAttribute("src", /^blob:/);
  await expect(page.locator("html")).toHaveAttribute("data-custom-background", "");

  // A full load of another page, then in-app navigation, then a reload: still there.
  await openPage(page, "/ulohy");
  await expect(layer(page).locator("img")).toHaveAttribute("src", /^blob:/);
  await page.getByRole("link", { name: "Kalendár" }).first().click();
  await expect(page).toHaveURL(/\/kalendar/);
  await expect(layer(page).locator("img")).toHaveAttribute("src", /^blob:/);
  await page.reload();
  await expect(layer(page).locator("img")).toHaveAttribute("src", /^blob:/);
  // Served from the device's cache after the first fetch.
  expect(await page.evaluate(async () => (await (await caches.open("ld-backgrounds-v1")).keys()).length)).toBe(1);

  await openPage(page);
  await gallery(page).getByRole("radio", { name: new RegExp(name) }).click();
  await page.getByRole("button", { name: "Zmazať pozadie" }).click();
  await page.getByRole("button", { name: "Naozaj zmazať" }).click();
  await expect(gallery(page).getByRole("radio", { name: new RegExp(name) })).toHaveCount(0);
  await expect(gallery(page).getByRole("radio", { name: /Atrament/ })).toHaveAttribute("aria-checked", "true");
  await expect(layer(page)).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-custom-background");
});

test("a video upload plays as the background", async ({ page }) => {
  test.setTimeout(120_000);
  const name = `${PREFIX} video ${Date.now()}`;
  await openPage(page);
  await upload(page, VIDEO, name);

  await openPage(page, "/");
  const video = layer(page).locator("video");
  await expect(video).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => !element.paused)).toBe(true);
  // The built-in video stands down under a custom one.
  const builtIn = page.locator("video:not([data-custom-background-video])");
  expect(await builtIn.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true);
});

test("the sixth background can't be uploaded", async ({ page }) => {
  test.setTimeout(180_000);
  await openPage(page);
  const existing = await gallery(page).getByRole("radio").count();
  // One radio is the built-in video.
  for (let i = existing - 1; i < 5; i++) {
    await upload(page, PHOTO, `${PREFIX} limit ${i + 1}`);
  }
  await expect(page.getByText("Máš 5 pozadí — najprv jedno zmaž.")).toBeVisible();
  const uploadTile = page.getByRole("button", { name: "Nahrať fotku alebo video" });
  await expect(uploadTile).toHaveAttribute("aria-disabled", "true");
});
