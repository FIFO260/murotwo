import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { BOTTOM_NAV_MORE, BOTTOM_NAV_PRIMARY, NAV_ITEMS, isNavItemActive } from "@/lib/nav-items";

describe("NAV_ITEMS", () => {
  it("points every item at a page that exists", () => {
    for (const item of NAV_ITEMS) {
      const page = path.join(process.cwd(), "app/(app)", item.href, "page.tsx");
      expect(existsSync(page), `${item.label} → ${item.href}`).toBe(true);
    }
  });

  it("splits into bottom nav + Viac without losing or repeating an item", () => {
    expect(BOTTOM_NAV_PRIMARY.map((item) => item.id)).toEqual(["overview", "financie", "ulohy"]);
    expect([...BOTTOM_NAV_PRIMARY, ...BOTTOM_NAV_MORE].map((item) => item.id).sort()).toEqual(
      NAV_ITEMS.map((item) => item.id).sort(),
    );
  });
});

describe("isNavItemActive", () => {
  it("matches the route and its sub-routes, but / only itself", () => {
    expect(isNavItemActive("/kalendar/zdroje", "/kalendar")).toBe(true);
    expect(isNavItemActive("/kalendar", "/kalendar")).toBe(true);
    expect(isNavItemActive("/kalendarx", "/kalendar")).toBe(false);
    expect(isNavItemActive("/ulohy", "/")).toBe(false);
    expect(isNavItemActive("/", "/")).toBe(true);
  });
});
