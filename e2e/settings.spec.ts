import { expect, test, type Locator, type Page } from "@playwright/test";

// F7 N1: /nastavenia against the real database (dev). Each test first puts
// the e2e user into a known state and puts back what it changed afterwards.

const E2E_PREFIX = "E2E Chata";

const settingsSwitch = (page: Page, name: string) => page.getByRole("switch", { name });

/** A click before hydration hits a button with no React handler yet and is lost — wait for React's props. */
async function openPage(page: Page, path = "/nastavenia") {
  await page.goto(path);
  await page.waitForFunction(() => {
    const control = document.querySelector("main [role='switch'], main [role='radio'], main button");
    return !!control && Object.keys(control).some((key) => key.startsWith("__reactProps"));
  });
}

/**
 * Clicks and waits for the Server Action's response: the UI flips optimistically
 * at once, so navigating on the visible state alone would race the save.
 */
async function clickAndSave(page: Page, target: Locator) {
  const saved = page.waitForResponse(
    (response) => response.request().method() === "POST" && !!response.request().headers()["next-action"],
  );
  await target.click();
  await saved;
}

async function setSwitch(page: Page, name: string, checked: boolean) {
  const control = settingsSwitch(page, name);
  if ((await control.getAttribute("aria-checked")) !== String(checked)) await clickAndSave(page, control);
  await expect(control).toHaveAttribute("aria-checked", String(checked));
}

test("theme is changed in Nastavenia only, and survives a reload", async ({ page }) => {
  await openPage(page);
  // The topbar has no theme picker any more (N0).
  await expect(page.getByRole("combobox", { name: "Téma" })).toHaveCount(0);

  const colours = page.getByRole("radiogroup", { name: "Farby" });
  try {
    await clickAndSave(page, colours.getByRole("radio", { name: "Amber" }));
    await expect(page.locator("html")).toHaveAttribute("data-theme", "amber");
    await openPage(page);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "amber");
    await expect(colours.getByRole("radio", { name: "Amber" })).toHaveAttribute("aria-checked", "true");
    // The background never follows the theme: the built-in video stays selected.
    const builtIn = page.getByRole("radiogroup", { name: "Pozadie" }).getByRole("radio", { name: /Atrament/ });
    await expect(builtIn).toHaveAttribute("aria-checked", "true");
  } finally {
    await clickAndSave(page, colours.getByRole("radio", { name: "Ink Violet" }));
    await expect(page.locator("html")).toHaveAttribute("data-theme", "ink-violet");
  }
});

test("weather locations: add by coordinates, show on Prehľad, rename, delete", async ({ page }) => {
  const name = `${E2E_PREFIX} ${Date.now()}`;
  const renamed = `${name} 2`;
  const weather = page.locator("#pocasie");
  const rowOf = (text: string) => weather.getByRole("listitem").filter({ hasText: text });
  const onOverview = (row: Locator) => row.getByText("Na Prehľade", { exact: true });

  async function remove(row: Locator) {
    await row.getByRole("button", { name: "Zmazať" }).click();
    await clickAndSave(page, row.getByRole("button", { name: "Naozaj zmazať" }));
  }

  // Leftovers of an earlier failed run would push the list to its limit.
  await openPage(page);
  while ((await rowOf(E2E_PREFIX).count()) > 0) {
    await remove(rowOf(E2E_PREFIX).first());
    await openPage(page);
  }
  const originalActive = (await weather
    .getByRole("listitem")
    .filter({ has: page.getByText("Na Prehľade", { exact: true }) })
    .locator("p")
    .first()
    .textContent())!.trim();

  await weather.getByRole("button", { name: "Pridať lokalitu" }).click();
  await weather.getByRole("button", { name: "Zadať súradnice ručne" }).click();
  await weather.getByLabel("Názov").fill(name);
  await weather.getByLabel("Šírka").fill("49,0811");
  await weather.getByLabel("Dĺžka").fill("19,6118");
  await clickAndSave(page, weather.getByRole("button", { name: "Pridať", exact: true }));

  const row = rowOf(name);
  await expect(row).toBeVisible();
  await expect(row).toContainText("49,0811, 19,6118");

  try {
    await clickAndSave(page, row.getByRole("button", { name: "Zobrazovať na Prehľade" }));
    await expect(onOverview(row)).toBeVisible();
    await openPage(page, "/");
    // The weather card names its location (and lists it in the switcher too).
    await expect(page.getByText(name).first()).toBeVisible();

    await openPage(page);
    await row.getByRole("button", { name: "Premenovať" }).click();
    // In rename mode the name lives only in the input's value, so the row no longer matches by text.
    const nameInput = weather.getByRole("textbox", { name: `Nový názov pre ${name}` });
    await nameInput.fill(renamed);
    const saved = page.waitForResponse((response) => !!response.request().headers()["next-action"]);
    await nameInput.press("Enter");
    await saved;
    await expect(rowOf(renamed)).toBeVisible();

    // Two clicks: the first only arms the button. The one on Prehľad moves to the first location left.
    await remove(rowOf(renamed));
    await expect(rowOf(name)).toHaveCount(0);
  } finally {
    await openPage(page);
    while ((await rowOf(E2E_PREFIX).count()) > 0) {
      await remove(rowOf(E2E_PREFIX).first());
      await openPage(page);
    }
    const original = rowOf(originalActive);
    const show = original.getByRole("button", { name: "Zobrazovať na Prehľade" });
    if (await show.count()) await clickAndSave(page, show);
    await expect(onOverview(original)).toBeVisible();
  }
});

test("single-key calendar shortcuts can be turned off", async ({ page }) => {
  const newEvent = page.getByRole("dialog", { name: "Nová udalosť" });
  await openPage(page);
  await setSwitch(page, "Jednoklávesové skratky", true);
  await setSwitch(page, "Jednoklávesové skratky", false);

  try {
    await openPage(page, "/kalendar");
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("n");
    // Nothing to wait for when nothing should happen — give a listener time to react.
    await page.waitForTimeout(500);
    await expect(newEvent).toHaveCount(0);
  } finally {
    await openPage(page);
    await setSwitch(page, "Jednoklávesové skratky", true);
  }

  await openPage(page, "/kalendar");
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("n");
  await expect(newEvent).toBeVisible();
  await page.keyboard.press("Escape");
});

test("video on mobile is saved", async ({ page }) => {
  await openPage(page);
  await setSwitch(page, "Video na mobile", true);
  await setSwitch(page, "Video na mobile", false);
  try {
    await openPage(page);
    await expect(settingsSwitch(page, "Video na mobile")).toHaveAttribute("aria-checked", "false");
  } finally {
    await setSwitch(page, "Video na mobile", true);
    await openPage(page);
    await expect(settingsSwitch(page, "Video na mobile")).toHaveAttribute("aria-checked", "true");
  }
});

test("custom colours: unreadable can't be saved; saved ones paint before hydration, app-wide", async ({ page }) => {
  const html = page.locator("html");
  const accent = () => page.evaluate(() => document.documentElement.style.getPropertyValue("--accent"));
  await openPage(page);
  const colours = page.getByRole("radiogroup", { name: "Farby" });

  try {
    await colours.getByRole("radio", { name: "Vlastné" }).click();
    await page.getByLabel("Hlavná farba", { exact: true }).fill("#1e1b4b");
    await page.getByLabel("Druhá farba", { exact: true }).fill("#c6f432");
    const save = page.getByRole("button", { name: "Uložiť farby" });
    await expect(save).toBeDisabled();
    await page.getByRole("button", { name: "Upraviť pre čitateľnosť" }).click();
    await expect(save).toBeEnabled();

    await page.getByLabel("Hlavná farba", { exact: true }).fill("#f43f5e");
    await clickAndSave(page, save);
    await expect(html).toHaveAttribute("data-theme", "custom");
    expect(await accent()).toBe("#f43f5e");

    // Full load: the pre-paint script has set the colours by DOMContentLoaded, before React runs.
    await page.goto("/ulohy", { waitUntil: "domcontentloaded" });
    await expect(html).toHaveAttribute("data-theme", "custom");
    expect(await accent()).toBe("#f43f5e");

    // In-app navigation keeps them (the provider in Shell owns them).
    await openPage(page, "/ulohy");
    await page.getByRole("link", { name: "Kalendár" }).first().click();
    await expect(page).toHaveURL(/\/kalendar/);
    expect(await accent()).toBe("#f43f5e");
  } finally {
    await openPage(page);
    await clickAndSave(page, colours.getByRole("radio", { name: "Ink Violet" }));
    await expect(html).toHaveAttribute("data-theme", "ink-violet");
    expect(await accent()).toBe("");
  }
});

test("the display name appears in the greeting, and without one the greeting stands alone", async ({ page }) => {
  const field = page.getByLabel("Zobrazované meno");
  const greeting = page.getByRole("banner").locator("p").first();

  async function saveName(value: string) {
    await openPage(page);
    // Profil is the first section; on desktop every section is open.
    await field.fill(value);
    const saved = page.waitForResponse(
      (response) => response.request().method() === "POST" && !!response.request().headers()["next-action"],
    );
    await field.press("Enter");
    await saved;
  }

  try {
    await saveName("E2E Meno");
    await openPage(page, "/ulohy");
    await expect(greeting).toHaveText(/^Dobr(é ráno|ý deň|ý večer|ú noc), E2E Meno$/);

    await saveName("");
    await openPage(page, "/ulohy");
    await expect(greeting).toHaveText(/^Dobr(é ráno|ý deň|ý večer|ú noc)$/);
  } finally {
    // The e2e user has no name: leave it that way.
    await openPage(page);
    if ((await field.inputValue()) !== "") await saveName("");
  }
});
