import { expect, test } from "@playwright/test";

import { CSV_VIEW_OPTIONS } from "../lib/export/views";

// F7 block E against dev: the export is what an aal2 session of this user may read, nothing more —
// and never a credential, even though calendar_sources holds encrypted ones.

test("JSON export: everything, attachment, no-store, no credentials", async ({ page }) => {
  const response = await page.request.get("/nastavenia/export?format=json");
  expect(response.status()).toBe(200);
  const headers = response.headers();
  expect(headers["content-type"]).toContain("application/json");
  expect(headers["content-disposition"]).toMatch(/^attachment; filename="life-dashboard-\d{4}-\d{2}-\d{2}\.json"$/);
  expect(headers["cache-control"]).toContain("no-store");

  const body = await response.text();
  // Encrypted credentials start with "v1:" (calendar_sources check); external events aren't exported.
  expect(body).not.toMatch(/credentials|"v1:|external_events|dedupe_hash/);
  const data = JSON.parse(body);
  expect(data.schemaVersion).toMatch(/^\d{14}$/);
  for (const table of ["transactions", "accounts", "tasks", "events", "user_settings", "backgrounds"]) {
    expect(Array.isArray(data.tables[table]), table).toBe(true);
  }
  expect(data.tables.user_settings).toHaveLength(1);
});

test("CSV export: every view is a BOM-prefixed, semicolon-separated attachment", async ({ page }) => {
  for (const { id } of CSV_VIEW_OPTIONS) {
    const response = await page.request.get(`/nastavenia/export?format=csv&tabulka=${id}`);
    expect(response.status(), id).toBe(200);
    expect(response.headers()["content-type"], id).toContain("text/csv");
    expect(response.headers()["content-disposition"], id).toContain(`life-dashboard-${id}-`);
    const csv = await response.text();
    expect(csv.charCodeAt(0), `${id} BOM`).toBe(0xfeff);
    expect(csv.split("\r\n")[0], id).toContain(";");
  }
});

test("unknown formats and views are refused", async ({ page }) => {
  expect((await page.request.get("/nastavenia/export?format=xml")).status()).toBe(400);
  expect((await page.request.get("/nastavenia/export?format=csv&tabulka=calendar_sources")).status()).toBe(400);
});

test("without a session there is no export", async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined });
  const response = await context.request.get("/nastavenia/export?format=json", { maxRedirects: 0 });
  // proxy.ts redirects to the login page first; the route itself would answer 401.
  expect([307, 401]).toContain(response.status());
  expect(await response.text()).not.toContain("schemaVersion");
  await context.close();
});

test("the Dáta section downloads the JSON file", async ({ page }) => {
  await page.goto("/nastavenia#data");
  await page.waitForFunction(() => {
    const control = document.querySelector("main [role='switch']");
    return !!control && Object.keys(control).some((key) => key.startsWith("__reactProps"));
  });
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Stiahnuť JSON" }).click();
  expect((await download).suggestedFilename()).toMatch(/^life-dashboard-\d{4}-\d{2}-\d{2}\.json$/);
});
