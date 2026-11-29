import { expect, test, type Page } from "@playwright/test";

// F3 fix round: a Kanban/Opakované row ran past the viewport edge on a real
// 360px phone (horizontal scroll where there should never be any). This
// guards every top-level route — and every tab on /ulohy, since the bug
// was tab-specific — at that exact width.

test.use({ viewport: { width: 360, height: 800 } });

async function expectNoHorizontalOverflow(page: Page, label: string) {
  // Phones scroll inside the shell's scroll area (ShellScroll), which would hide a too-wide page from the document.
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const scroll = document.querySelector("[data-shell-scroll]") ?? document.documentElement;
    return { scrollWidth: scroll.scrollWidth, clientWidth: scroll.clientWidth };
  });
  expect(scrollWidth, `${label}: document is wider than the viewport (horizontal scroll)`).toBeLessThanOrEqual(
    clientWidth,
  );
}

const ULOHY_TABS = ["Zoznam", "Kanban", "Projekty", "Opakované"];

test("no page is wider than a 360px viewport", async ({ page }) => {
  await page.goto("/");
  await expectNoHorizontalOverflow(page, "/");

  await page.goto("/ulohy");
  for (const tab of ULOHY_TABS) {
    await page.getByRole("tab", { name: tab }).click();
    await expectNoHorizontalOverflow(page, `/ulohy (${tab})`);
  }

  for (const route of [
    "/financie",
    "/financie/transakcie",
    "/financie/kategorie",
    "/financie/platby",
    "/financie/rozpocty",
    "/financie/ucty",
    "/financie/sporenie",
    "/financie/dlhy",
    "/financie/investicie",
    "/financie/plan",
  ]) {
    await page.goto(route);
    await expectNoHorizontalOverflow(page, route);
  }
});
