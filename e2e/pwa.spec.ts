import { expect, test } from "@playwright/test";

import { ICONS } from "../lib/pwa/icons";

// F7 block P against a production build (playwright.pwa.config.ts): installable, an offline page, and no
// app data in any cache the service worker owns.

const PRECACHE = ["/offline.html", "/icons/icon-192.png?v=3", "/videos/ink-violet-poster-v1.jpg"];

test("manifest, icons, service worker and offline page load without a session", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const request = context.request;

  const manifest = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
  expect(manifest.status()).toBe(200);
  const data = await manifest.json();
  expect(data).toMatchObject({
    name: "Life Dashboard",
    short_name: "Life",
    start_url: "/",
    display: "standalone",
    lang: "sk",
    theme_color: "#0a0a10",
  });
  expect(data.icons.map((icon: { purpose: string }) => icon.purpose)).toEqual(["any", "any", "maskable"]);

  // Every icon the manifest and the page head link, versioned (lib/pwa/icons.ts), served without a session.
  for (const path of Object.values(ICONS)) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"], path).toMatch(/^image\//);
  }
  expect(data.icons.map((icon: { src: string }) => icon.src)).toEqual([
    ICONS.any192,
    ICONS.any512,
    ICONS.maskable512,
  ]);
  // The service worker and the offline page repeat the icon version by hand — they must match.
  expect(PRECACHE).toContain(ICONS.any192);
  expect(await (await request.get("/sw.js")).text()).toContain(`"${ICONS.any192}"`);
  expect(await (await request.get("/offline.html")).text()).toContain(ICONS.any192);

  // The built-in background is versioned by name and cached for a year (F7 block A — it was refetched every visit).
  for (const path of ["/videos/ink-violet-720-v1.mp4", "/videos/ink-violet-poster-v1.jpg"]) {
    const response = await request.head(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(200);
    expect(response.headers()["cache-control"], path).toBe("public, max-age=31536000, immutable");
  }

  const worker = await request.get("/sw.js", { maxRedirects: 0 });
  expect(worker.status()).toBe(200);
  expect(worker.headers()["cache-control"]).toContain("no-store");
  expect(worker.headers()["content-type"]).toContain("javascript");

  const offline = await request.get("/offline.html", { maxRedirects: 0 });
  expect(offline.status()).toBe(200);
  expect(await offline.text()).toContain("Si offline");
  await context.close();
});

test("offline, a page navigation shows the offline page; the worker caches nothing of the app", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // The first load registered the worker; the next one runs under its control.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  const cached = await page.evaluate(async () => {
    const result: Record<string, string[]> = {};
    for (const name of await caches.keys()) {
      result[name] = (await (await caches.open(name)).keys()).map((request) => {
        const url = new URL(request.url);
        return url.pathname + url.search;
      });
    }
    return result;
  });
  expect(cached["ld-offline-v4"]?.sort()).toEqual([...PRECACHE].sort());
  // Any other cache is only the custom background's (block V) — never pages, RSC or data.
  for (const [name, paths] of Object.entries(cached)) {
    if (name === "ld-offline-v4") continue;
    expect(name).toBe("ld-backgrounds-v1");
    for (const path of paths) expect(path).toMatch(/^\/__background\//);
  }

  await context.setOffline(true);
  try {
    await page.goto("/ulohy");
    await expect(page.getByRole("heading", { name: "Si offline" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Skúsiť znova" })).toHaveAttribute("href", "/");
  } finally {
    await context.setOffline(false);
  }
  await page.goto("/ulohy");
  await expect(page.getByRole("heading", { name: "Úlohy", level: 1 })).toBeVisible();
});
