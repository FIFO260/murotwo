import { expect, test, type Page } from "@playwright/test";

// F5.5 block H: every page carries the security headers, and the CSP breaks
// nothing — no violation in the console, the background video plays, the
// self-hosted fonts load and the server-fetched weather renders.

const EXPECTED_HEADERS = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "cross-origin-opener-policy": "same-origin",
  "x-robots-tag": "noindex, nofollow, noarchive",
};

function collectCspViolations(page: Page): string[] {
  const violations: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (/Content Security Policy|Refused to (load|execute|apply|connect|frame)/i.test(text)) violations.push(text);
  });
  return violations;
}

async function expectSecurityHeaders(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response, path).not.toBeNull();
  const headers = response!.headers();
  for (const [key, value] of Object.entries(EXPECTED_HEADERS)) {
    expect(headers[key], `${path}: ${key}`).toBe(value);
  }
  expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
  expect(headers["x-powered-by"], path).toBeUndefined();
}

test("signed-in pages send the security headers without CSP violations", async ({ page }) => {
  const violations = collectCspViolations(page);

  for (const path of ["/", "/financie", "/financie/investicie", "/financie/plan", "/kalendar", "/ulohy"]) {
    await expectSecurityHeaders(page, path);
    // Not "networkidle" — the looping video and the dev HMR socket never let the network settle.
    await page.waitForLoadState("load");
    await expect(page.locator("main").first()).toBeVisible();
  }

  await page.goto("/");
  await expect(page.getByText(/°C/).first()).toBeVisible();
  const media = await page.evaluate(async () => {
    await document.fonts.ready;
    const video = document.querySelector("video");
    return {
      fontsLoaded: document.fonts.status === "loaded" && [...document.fonts].some((font) => font.status === "loaded"),
      videoReady: (video?.readyState ?? 0) >= 2,
    };
  });
  expect(media.fontsLoaded, "self-hosted fonts loaded").toBe(true);
  expect(media.videoReady, "background video has data").toBe(true);

  expect(violations).toEqual([]);
});

test("the login page and robots.txt are covered too", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  const violations = collectCspViolations(page);

  await expectSecurityHeaders(page, "/prihlasenie");
  await expect(page.getByRole("button", { name: "Prihlásiť sa" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");

  const robots = await page.request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain("Disallow: /");

  expect(violations).toEqual([]);
  await context.close();
});
