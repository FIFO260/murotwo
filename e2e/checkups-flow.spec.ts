import { expect, test, type Locator, type Page } from "@playwright/test";

import { bratislavaISODate } from "./dates";

// F8 Prehliadky, on the dedicated e2e user (never the owner's account): a check-up that needs booking shows on
// Prehľad, gets an appointment in the "Zdravie" layer (stethoscope icon, hideable), and "Bol som" on the
// appointment restarts its interval. Plus the phone's Agenda · Prehliadky switch.

const NAME = "E2E Zubár";

test.use({ timezoneId: "Europe/Bratislava" });

/** "28. 11. 2026" — how the app prints a plain date. */
function skDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day}. ${month}. ${year}`;
}

const card = (page: Page) => page.locator(`li[data-checkup="${NAME}"]`);
const item = (page: Page): Locator => page.getByRole("button", { name: new RegExp(`^${NAME},`) });

/** Click until it takes — cards and items hydrate in streamed chunks after the header. */
async function clickUntil(target: Locator, appears: Locator) {
  await expect(async () => {
    await target.click();
    await expect(appears).toBeVisible({ timeout: 1_000 });
  }).toPass();
}

async function openCheckups(page: Page) {
  await page.goto("/kalendar?pohlad=prehliadky");
  await expect(page.getByRole("radio", { name: "Prehliadky" }).first()).toBeAttached();
}

async function openAgenda(page: Page, dateISO: string) {
  await page.goto(`/kalendar?pohlad=agenda&datum=${dateISO}`);
  await expect(page.getByRole("button", { name: "Nová udalosť" }).first()).toBeVisible();
}

/** Self-healing: removes the test check-up and any appointment left from an aborted run. */
async function cleanup(page: Page) {
  await openCheckups(page);
  while ((await card(page).count()) > 0) {
    await clickUntil(
      card(page).first().getByRole("button", { name: `Ďalšie možnosti — ${NAME}` }),
      page.getByRole("button", { name: "Zmazať prehliadku" }),
    );
    await page.getByRole("button", { name: "Zmazať prehliadku" }).click();
    await page.getByRole("button", { name: "Naozaj zmazať aj s návštevami?" }).click();
    await expect.poll(() => card(page).count()).toBe(0);
    await openCheckups(page);
  }
  await openAgenda(page, bratislavaISODate(-1));
  let remaining = await item(page).count();
  while (remaining > 0) {
    await clickUntil(item(page).first(), page.getByRole("button", { name: /^Zmazať$/ }));
    await page.getByRole("button", { name: /^Zmazať$/ }).click();
    await page.getByRole("button", { name: /^Naozaj zmazať/ }).click();
    await expect.poll(() => item(page).count()).toBeLessThan(remaining);
    remaining = await item(page).count();
  }
}

async function setHealthLayer(page: Page, visible: boolean) {
  await page.getByRole("button", { name: /^Vrstvy/ }).click();
  const checkbox = page.getByRole("checkbox", { name: "Termíny prehliadok" });
  if ((await checkbox.getAttribute("aria-checked")) !== String(visible)) {
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" && (response.request().postData() ?? "").includes("healthLayer"),
    );
    await checkbox.click();
    await saved;
  }
  await page.keyboard.press("Escape");
}

test("a check-up: needs booking → booked in the Zdravie layer → 'Bol som' restarts the interval", async ({ page }) => {
  test.setTimeout(300_000);
  await cleanup(page);

  try {
    // 1. A dentist every 6 months, last visit ~5 months 3 weeks ago → due within 30 days.
    const lastVisit = bratislavaISODate(-170);
    await openCheckups(page);
    await clickUntil(
      page.getByRole("main").getByRole("button", { name: "Nová prehliadka" }).first(),
      page.getByRole("dialog", { name: "Nová prehliadka" }),
    );
    const form = page.getByRole("dialog", { name: "Nová prehliadka" });
    // A suggestion fills the interval; the name is then made unique to the test.
    await form.getByRole("button", { name: /^Zubár/ }).click();
    await expect(form.getByLabel("Raz za (mesiacov)")).toHaveValue("6");
    await form.getByLabel("Názov").fill(NAME);
    await form.getByLabel("Posledná návšteva (nepovinné)").fill(lastVisit);
    await form.getByLabel("Lekár (nepovinné)").fill("MUDr. Test");
    await form.getByRole("button", { name: "Pridať" }).click();
    await expect(form).toHaveCount(0);
    await expect(card(page).getByText("Treba sa objednať")).toBeVisible();
    await expect(card(page).getByText(skDate(lastVisit))).toBeVisible();

    // 2. Prehľad: one hint line, no card of its own.
    await page.goto("/");
    await expect(page.getByRole("link", { name: new RegExp(`${NAME} — treba sa objednať`) })).toBeVisible();

    // 3. Objednať → the event form comes prefilled, one-off (no repeat field), booked for tomorrow 10:00.
    const tomorrow = bratislavaISODate(1);
    await openCheckups(page);
    await clickUntil(card(page).getByRole("button", { name: "Objednať" }), page.getByRole("dialog", { name: "Nová udalosť" }));
    const eventForm = page.getByRole("dialog", { name: "Nová udalosť" });
    await expect(eventForm.getByLabel("Názov")).toHaveValue(NAME);
    await expect(eventForm.getByRole("combobox", { name: "Prehliadka" })).toHaveText(NAME);
    await expect(eventForm.getByRole("combobox", { name: "Opakovanie" })).toHaveCount(0);
    await eventForm.getByLabel("Začiatok").fill(tomorrow);
    await eventForm.getByLabel("Koniec").fill(tomorrow);
    await eventForm.getByLabel("Čas začiatku").fill("10:00");
    await eventForm.getByLabel("Čas konca").fill("10:30");
    await eventForm.getByRole("button", { name: "Vytvoriť" }).click();
    await expect(eventForm).toHaveCount(0);
    await expect(card(page).getByText("Objednané")).toBeVisible();
    await expect(card(page).getByText(`Termín ${skDate(tomorrow)}`)).toBeVisible();
    // A future appointment: no list-level "Bol som" (it would log today instead of the appointment).
    await expect(card(page).getByRole("button", { name: /^Bol som/ })).toHaveCount(0);

    // 4. Prehľad: the hint is gone, the appointment is among upcoming events with the stethoscope.
    await page.goto("/");
    const upcoming = page.getByRole("link", { name: new RegExp(NAME) });
    await expect(upcoming).toBeVisible();
    await expect(upcoming.getByRole("img", { name: "Prehliadka" })).toBeVisible();
    await expect(page.getByText(`${NAME} — treba sa objednať`)).toHaveCount(0);

    // 5. Agenda: icon; popover names the check-up and holds "Bol som" back until it starts.
    await openAgenda(page, bratislavaISODate());
    await expect(item(page).getByRole("img", { name: "Prehliadka" })).toBeVisible();
    await clickUntil(item(page), page.getByText(`Prehliadka: ${NAME}`));
    await expect(page.getByText("„Bol som“ zapíšeš od začiatku termínu.")).toBeVisible();
    await page.keyboard.press("Escape");

    // 6. The Zdravie layer hides only the appointment.
    await setHealthLayer(page, false);
    await expect(item(page)).toHaveCount(0);
    await setHealthLayer(page, true);
    await expect(item(page)).toHaveCount(1);

    // 7. Move it to yesterday (it happened) → "Bol som" on the appointment logs the visit.
    const yesterday = bratislavaISODate(-1);
    await clickUntil(item(page), page.getByRole("button", { name: "Upraviť" }));
    await page.getByRole("button", { name: "Upraviť" }).click();
    const editForm = page.getByRole("dialog", { name: "Upraviť udalosť" });
    await editForm.getByLabel("Začiatok").fill(yesterday);
    await editForm.getByLabel("Koniec").fill(yesterday);
    await editForm.getByRole("button", { name: "Uložiť" }).click();
    await expect(editForm).toHaveCount(0);

    await openAgenda(page, yesterday);
    await clickUntil(item(page), page.getByRole("button", { name: "Bol som" }));
    await page.getByRole("button", { name: "Bol som" }).click();
    await expect(page.getByText("Návšteva zapísaná.")).toBeVisible();
    await clickUntil(item(page), page.getByText("Navštívené"));
    await page.keyboard.press("Escape");

    // 8. The interval restarted from yesterday.
    await openCheckups(page);
    await expect(card(page).getByText("V poriadku")).toBeVisible();
    await expect(card(page).getByText(skDate(yesterday))).toBeVisible();
    await expect(card(page).getByRole("button", { name: "Objednať" })).toBeVisible();
  } finally {
    await setHealthLayerSafe(page);
    await cleanup(page);
  }
});

/** The layer back on whatever happened above (the e2e user's prefs persist between runs). */
async function setHealthLayerSafe(page: Page) {
  await openAgenda(page, bratislavaISODate());
  await setHealthLayer(page, true);
}

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Agenda · Prehliadky switch, and the + adds a check-up there", async ({ page }) => {
    await page.goto("/kalendar");
    const prehliadky = page.getByRole("radio", { name: "Prehliadky" });
    await expect(prehliadky).toBeVisible();
    // One "+" on a phone: the floating one. The toolbar's (the N-shortcut button) is desktop-only.
    await expect(page.getByRole("button", { name: "Nová udalosť" }).last()).toBeVisible();
    await expect(page.locator('main [aria-keyshortcuts="N"]')).toBeHidden();
    await expect(page.getByRole("radio", { name: "Agenda" })).toHaveAttribute("aria-checked", "true");
    await clickUntil(prehliadky, page.getByText("Zatiaľ žiadne prehliadky"));
    await expect(page).toHaveURL(/pohlad=prehliadky/);

    // The floating + follows the page (CreateActionProvider).
    await clickUntil(
      page.getByRole("button", { name: "Nová prehliadka" }).last(),
      page.getByRole("dialog", { name: "Nová prehliadka" }),
    );
    await page.keyboard.press("Escape");

    await page.getByRole("radio", { name: "Agenda" }).click();
    await expect(page.getByRole("radio", { name: "Agenda" })).toHaveAttribute("aria-checked", "true");
    await expect(page).not.toHaveURL(/pohlad=prehliadky/);
  });
});
