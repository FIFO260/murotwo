import { expect, test, type Locator, type Page } from "@playwright/test";

import { bratislavaISODate } from "./dates";

// Reuses e2e/global.setup.ts's authenticated session (dedicated test user,
// never the owner's account). Only own events and the task layer are
// exercised — external providers are covered by unit tests on their
// normalizers and are never called from e2e (the test user has no sources).

const TIMED = "E2E Seminár";
const RECURRING = "E2E Rozvrh";
const ALL_DAY = "E2E Celodenná";
const TASK = "E2E Úloha v kalendári";
const TAG = "E2E Rozvrh štítok";

test.use({ timezoneId: "Europe/Bratislava" });

const WEEKDAY_NAMES = ["pondelok", "utorok", "streda", "štvrtok", "piatok", "sobota", "nedeľa"];

const todayISO = () => bratislavaISODate();

function todayWeekdayName(): string {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Bratislava", weekday: "short" }).format(new Date());
  return WEEKDAY_NAMES[["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(weekday)];
}

/** Every calendar item exposes its full label ("Title, day time, …") as its accessible name. */
function item(page: Page, title: string): Locator {
  return page.getByRole("button", { name: new RegExp(`^${title},`) });
}

async function openCalendar(page: Page, view: "mesiac" | "tyzden" | "den" | "agenda", dateISO = todayISO()) {
  await page.goto(`/kalendar?pohlad=${view}&datum=${dateISO}`);
  // .first(): the toolbar button (an empty agenda adds a second one).
  await expect(page.getByRole("button", { name: "Nová udalosť" }).first()).toBeVisible();
}

/** Deletes every own event with this title from the 30-day agenda — self-healing against an aborted run. */
async function deleteEvents(page: Page, title: string) {
  await openCalendar(page, "agenda");
  let remaining = await item(page, title).count();
  while (remaining > 0) {
    await item(page, title).first().click();
    await page.getByRole("button", { name: /^Zmazať( celú sériu)?$/ }).click();
    await page.getByRole("button", { name: /^Naozaj zmazať/ }).click();
    // A series removes all its occurrences at once — wait for the revalidated
    // render instead of a fixed delay (clicking mid-refresh hits detached nodes).
    await expect.poll(() => item(page, title).count()).toBeLessThan(remaining);
    remaining = await item(page, title).count();
  }
}

async function deleteTasks(page: Page, title: string) {
  await page.goto("/ulohy");
  await page.getByRole("tab", { name: "Zoznam" }).click();
  const rows = () => page.locator("li", { hasText: title });
  let remaining = await rows().count();
  while (remaining > 0) {
    await rows().first().getByText(title).click();
    // Two-click guard in TaskFormSheet: the same locator hits the armed button the second time.
    await page.getByRole("button", { name: "Zmazať" }).click();
    await page.getByRole("button", { name: "Zmazať" }).click();
    await expect(rows()).toHaveCount(remaining - 1);
    remaining -= 1;
  }
}

async function setLayer(page: Page, label: string, visible: boolean) {
  await page.getByRole("button", { name: /^Vrstvy/ }).click();
  const checkbox = page.getByRole("checkbox", { name: label });
  if ((await checkbox.getAttribute("aria-checked")) !== String(visible)) {
    // The switch is optimistic; wait for its Server Action to persist before
    // the test navigates away (a navigation would abort the in-flight POST).
    // Matched by payload: the shell's RecurringPaymentsCatchUp also POSTs a
    // Server Action on every page mount and would satisfy a bare POST wait.
    const saved = page.waitForResponse(
      (response) => response.request().method() === "POST" && (response.request().postData() ?? "").includes("tasksLayer"),
    );
    await checkbox.click();
    await saved;
  }
  await page.keyboard.press("Escape");
}

async function createEvent(page: Page, fill: (dialog: Locator) => Promise<void>) {
  await page.getByRole("button", { name: "Nová udalosť" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Nová udalosť" });
  await fill(dialog);
  await dialog.getByRole("button", { name: "Vytvoriť" }).click();
  await expect(dialog).toHaveCount(0);
}

test("own events: create timed, weekly recurring and all-day, delete one occurrence, layers, Overview, task layer, cleanup", async ({
  page,
}) => {
  const today = todayISO();

  // --- Idempotent start ---
  await deleteEvents(page, TIMED);
  await deleteEvents(page, RECURRING);
  await deleteEvents(page, ALL_DAY);
  await deleteTasks(page, TASK);
  // Layer prefs persist per user — an aborted run may have left the task layer off.
  await openCalendar(page, "tyzden");
  await setLayer(page, "Úlohy s termínom", true);

  // --- Timed event today, 10:00–11:00 — visible in week and day view ---
  await openCalendar(page, "tyzden");
  await createEvent(page, async (dialog) => {
    await dialog.getByLabel("Názov").fill(TIMED);
    await dialog.getByLabel("Čas začiatku").fill("10:00");
    await dialog.getByLabel("Čas konca").fill("11:00");
  });
  await expect(item(page, TIMED)).toHaveCount(1);
  await expect(item(page, TIMED)).toHaveAccessibleName(new RegExp(`^${TIMED}, .* 10:00–11:00`));
  await openCalendar(page, "den");
  await expect(item(page, TIMED)).toHaveCount(1);

  // --- Weekly recurring event on today's weekday, with a tag ---
  await openCalendar(page, "tyzden");
  await createEvent(page, async (dialog) => {
    await dialog.getByLabel("Názov").fill(RECURRING);
    await dialog.getByLabel("Čas začiatku").fill("08:00");
    await dialog.getByLabel("Čas konca").fill("09:30");
    await dialog.getByLabel("Opakovanie").click();
    await page.getByRole("option", { name: "Týždenne" }).click();
    // The picker preselects the start date's weekday (today).
    await expect(dialog.getByRole("button", { name: todayWeekdayName(), exact: true })).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: /Viac možností/ }).click();
    await dialog.getByLabel("Štítok").fill(TAG);
  });
  // …and the tag might still be in hiddenTags from an aborted run.
  await setLayer(page, TAG, true);
  await expect(item(page, RECURRING)).toHaveCount(1);

  // Next week has it too.
  await page.getByRole("button", { name: "Nasledujúce obdobie" }).click();
  await expect(item(page, RECURRING)).toHaveCount(1);

  // --- Delete just that next-week occurrence ---
  await item(page, RECURRING).click();
  await page.getByRole("button", { name: "Zmazať tento výskyt" }).click();
  await page.getByRole("button", { name: "Naozaj zmazať tento výskyt?" }).click();
  await expect(item(page, RECURRING)).toHaveCount(0);
  // …while this week's and the week after's remain.
  await page.getByRole("button", { name: "Nasledujúce obdobie" }).click();
  await expect(item(page, RECURRING)).toHaveCount(1);
  await openCalendar(page, "tyzden");
  await expect(item(page, RECURRING)).toHaveCount(1);

  // --- Layers: hiding the tag hides the series; persisted across reload ---
  await setLayer(page, TAG, false);
  await expect(item(page, RECURRING)).toHaveCount(0);
  await expect(item(page, TIMED)).toHaveCount(1);
  await page.reload();
  await expect(item(page, RECURRING)).toHaveCount(0);
  await setLayer(page, TAG, true);
  await expect(item(page, RECURRING)).toHaveCount(1);

  // --- All-day event in the month view ---
  await openCalendar(page, "mesiac");
  await createEvent(page, async (dialog) => {
    await dialog.getByLabel("Názov").fill(ALL_DAY);
    await dialog.getByText("Celý deň").click();
    await expect(dialog.getByLabel("Čas začiatku")).toHaveCount(0);
  });
  await expect(item(page, ALL_DAY)).toHaveCount(1);
  await expect(item(page, ALL_DAY)).toHaveAccessibleName(new RegExp(`^${ALL_DAY}, .* celý deň`));

  // --- Overview lists it ---
  await page.goto("/");
  // Dev-only: `next dev` can serve a stale PPR shell on the first navigation
  // after a mutation (verified not to happen in production — wiki nextjs-16).
  await page.reload();
  await expect(page.getByText("Nadchádzajúce udalosti")).toBeVisible();
  await expect(page.getByText(ALL_DAY)).toBeVisible();

  // --- Task layer: a task due today shows up, and the layer switch hides it ---
  // Open the palette via the topbar (a keyboard shortcut fired before hydration is lost).
  await page.getByRole("button", { name: /Hľadať/ }).click();
  const paletteInput = page.getByPlaceholder(/Hľadaj/);
  await expect(paletteInput).toBeVisible();
  await paletteInput.fill(`úloha dnes ${TASK}`);
  // Wait for the quick-add Server Action itself before navigating away (a
  // toast is a timing-dependent signal; a navigation would abort the POST).
  const created = page.waitForResponse(
    (response) => response.request().method() === "POST" && (response.request().postData() ?? "").includes(TASK),
  );
  await page.getByRole("option", { name: new RegExp(`Vytvoriť úlohu „${TASK}“`) }).click();
  expect((await created).ok()).toBe(true);
  await openCalendar(page, "den", today);
  await expect(item(page, `Úloha: ${TASK}`)).toHaveCount(1);
  await setLayer(page, "Úlohy s termínom", false);
  await expect(item(page, `Úloha: ${TASK}`)).toHaveCount(0);
  await setLayer(page, "Úlohy s termínom", true);
  await expect(item(page, `Úloha: ${TASK}`)).toHaveCount(1);

  // --- No external sources for the test user: every provider is offered, none connected ---
  await page.goto("/kalendar/zdroje");
  await expect(page.getByText("Externé kalendáre")).toBeVisible();

  // --- Cleanup ---
  await deleteEvents(page, TIMED);
  await deleteEvents(page, RECURRING);
  await deleteEvents(page, ALL_DAY);
  await deleteTasks(page, TASK);
});
