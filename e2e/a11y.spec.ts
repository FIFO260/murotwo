import { appendFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { BUILT_IN_BRIGHTEST_SPOT, BUILT_IN_SCRIM_PCT } from "../lib/theme/glass-floor";

// F7 block A: axe (WCAG 2.0/2.1 A + AA) on every page, at desktop width and on a phone, and on the main dialogs.
// Critical and serious violations fail the run; moderate/minor are printed for the audit report.
// Colour contrast: axe can't see the video, so each scan swaps it for the worst case the glass floor covers (see
// worstCaseBackdrop).

const ROUTES = [
  "/",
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
  "/ulohy",
  "/ciele",
  "/navyky",
  "/kalendar",
  "/kalendar?pohlad=prehliadky",
  "/kalendar/zdroje",
  "/zabezpecenie",
  "/nastavenia",
];

const VIEWPORTS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
] as const;

const BLOCKING = new Set(["critical", "serious"]);

type Finding = { where: string; id: string; impact: string; help: string; targets: string[] };

/**
 * axe can't see video, and for content below the fold it ignores fixed layers (the scrim) too — it composes only
 * an element's own ancestors over the page colour. So the contrast check runs against the worst case instead: the
 * fixed background layers hidden and the page painted with the built-in video's brightest measured spot already
 * under its scrim (BUILT_IN_BRIGHTEST_SPOT at BUILT_IN_SCRIM_PCT — pure white at 75 % → rgb(64,64,64)). That is
 * exactly what the glass floor promises to survive (lib/theme/glass-floor.ts). Motion is finished first (the
 * sign-in card fades in).
 */
async function worstCaseBackdrop(page: Page) {
  const under = (channel: number) => Math.round(channel * (1 - BUILT_IN_SCRIM_PCT / 100));
  const { r, g, b } = BUILT_IN_BRIGHTEST_SPOT;
  await page.addStyleTag({
    content:
      `[data-background] { display: none !important; }` +
      `html { background-color: rgb(${under(r)}, ${under(g)}, ${under(b)}) !important; }`,
  });
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
}

async function scan(page: Page, where: string, include?: string): Promise<Finding[]> {
  await worstCaseBackdrop(page);
  // AXE_BEST_PRACTICE=1 adds axe's best-practice rules for an audit report — never blocking (see report()).
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
  if (process.env.AXE_BEST_PRACTICE) tags.push("best-practice");
  let builder = new AxeBuilder({ page }).withTags(tags);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  return violations.map((violation) => ({
    where,
    id: violation.id,
    // Best-practice rules aren't WCAG failures: report them, whatever axe rates them.
    impact: violation.tags.includes("best-practice")
      ? `best-practice/${violation.impact}`
      : (violation.impact ?? "unknown"),
    help: violation.help,
    targets: violation.nodes.slice(0, 8).map((node) => {
      // Contrast findings carry the measured pair — the report needs it to tell a real miss from glass over video.
      const data = node.any[0]?.data as { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined;
      const pair = data?.contrastRatio ? ` [${data.fgColor} on ${data.bgColor} = ${data.contrastRatio}]` : "";
      return `${node.target.join(" ")}${pair} «${node.html.slice(0, 80)}»`;
    }),
  }));
}

function report(findings: Finding[]) {
  const reported = findings.filter((finding) => !BLOCKING.has(finding.impact));
  // AXE_REPORT=<file> collects them for the audit report (the test runner doesn't show console output).
  if (reported.length && process.env.AXE_REPORT) {
    appendFileSync(process.env.AXE_REPORT, reported.map((finding) => JSON.stringify(finding)).join("\n") + "\n");
  }
  const blocking = findings.filter((finding) => BLOCKING.has(finding.impact));
  expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
}

/**
 * Streamed sections settle first (Suspense fallbacks would be scanned otherwise). Not "networkidle": the
 * background video keeps streaming.
 */
async function settled(page: Page) {
  await page.waitForFunction(() => !document.querySelector("main [data-skeleton]"), undefined, { timeout: 20_000 });
}

/** Waits until React has hydrated the page's controls (a click before that is lost). */
async function hydrated(page: Page) {
  await page.waitForFunction(() => {
    const control = document.querySelector("header button");
    return !!control && Object.keys(control).some((key) => key.startsWith("__reactProps"));
  });
}

for (const viewport of VIEWPORTS) {
  test(`every page passes axe (${viewport.name})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(viewport);
    const findings: Finding[] = [];
    for (const route of ROUTES) {
      await page.goto(route);
      await hydrated(page);
      await settled(page);
      findings.push(...(await scan(page, `${route} @${viewport.name}`)));
    }
    report(findings);
  });
}

test("the sign-in page passes axe", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/prihlasenie");
  await expect(page.getByRole("button", { name: "Prihlásiť sa" })).toBeVisible();
  const findings = await scan(page, "/prihlasenie");
  await context.close();
  report(findings);
});

test("the main dialogs pass axe", async ({ page }) => {
  test.setTimeout(120_000);
  const findings: Finding[] = [];

  // Desktop: quick entry from the header "+", the command palette.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await hydrated(page);
  await page.getByRole("banner").getByRole("button", { name: "Nová transakcia" }).click();
  await expect(page.getByRole("dialog", { name: "Nová transakcia" })).toBeVisible();
  findings.push(...(await scan(page, "quick entry @desktop", "[role='dialog']")));
  await page.keyboard.press("Escape");

  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  findings.push(...(await scan(page, "command palette", "[role='dialog']")));
  await page.keyboard.press("Escape");

  // A form sheet: a new task.
  await page.goto("/ulohy");
  await hydrated(page);
  // The page's own button: the header "+" has the same name once the page registers it (CreateActionProvider).
  await page.getByRole("main").getByRole("button", { name: "Nová úloha" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  findings.push(...(await scan(page, "new task", "[role='dialog']")));
  await page.keyboard.press("Escape");

  // Phone: the Viac sheet and quick entry from the floating +.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await hydrated(page);
  await page.getByRole("navigation", { name: "Hlavná navigácia" }).getByRole("button", { name: "Viac" }).click();
  await expect(page.getByRole("dialog", { name: "Viac" })).toBeVisible();
  findings.push(...(await scan(page, "Viac @phone", "[role='dialog']")));
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Nová transakcia" }).last().click();
  await expect(page.getByRole("dialog", { name: "Nová transakcia" })).toBeVisible();
  findings.push(...(await scan(page, "quick entry @phone", "[role='dialog']")));

  report(findings);
});

// F8: the Prehliadky list with a check-up on it (the test user has none, so the route scan sees the empty state),
// its add form with the suggestions, and the card's "more" overlay — desktop and phone.
test("Prehliadky with a check-up, its form and overlays pass axe", async ({ page }) => {
  test.setTimeout(120_000);
  const NAME = "E2E A11y prehliadka";
  const findings: Finding[] = [];
  const card = () => page.locator(`li[data-checkup="${NAME}"]`);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/kalendar?pohlad=prehliadky");
  await hydrated(page);
  await page.getByRole("main").getByRole("button", { name: "Nová prehliadka" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Nová prehliadka" });
  await expect(dialog).toBeVisible();
  findings.push(...(await scan(page, "new check-up @desktop", "[role='dialog']")));
  await dialog.getByLabel("Názov").fill(NAME);
  await dialog.getByRole("button", { name: "Pridať" }).click();
  await expect(card()).toBeVisible();

  try {
    await page.goto("/kalendar?pohlad=prehliadky");
    await hydrated(page);
    await settled(page);
    findings.push(...(await scan(page, "Prehliadky list @desktop")));
    await card().getByRole("button", { name: `Ďalšie možnosti — ${NAME}` }).click();
    await expect(page.getByRole("dialog", { name: NAME })).toBeVisible();
    findings.push(...(await scan(page, "check-up more @desktop", "[role='dialog']")));
    await page.keyboard.press("Escape");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/kalendar?pohlad=prehliadky");
    await hydrated(page);
    await settled(page);
    findings.push(...(await scan(page, "Prehliadky list @phone")));
    // The card hydrates in its own streamed chunk, after the header — retry until its sheet opens.
    await expect(async () => {
      await card().getByRole("button", { name: "Bol som" }).click();
      await expect(page.getByRole("dialog", { name: `Návšteva — ${NAME}` })).toBeVisible({ timeout: 1_000 });
    }).toPass();
    findings.push(...(await scan(page, "log visit sheet @phone", "[role='dialog']")));
    await page.keyboard.press("Escape");
  } finally {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/kalendar?pohlad=prehliadky");
    await hydrated(page);
    await card().getByRole("button", { name: `Ďalšie možnosti — ${NAME}` }).click();
    await page.getByRole("button", { name: "Zmazať prehliadku" }).click();
    await page.getByRole("button", { name: "Naozaj zmazať aj s návštevami?" }).click();
    await expect(card()).toHaveCount(0);
  }
  report(findings);
});
