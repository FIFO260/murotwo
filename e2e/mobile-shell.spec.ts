import { expect, test, type Page } from "@playwright/test";

import { BOTTOM_NAV_MORE, NAV_ITEMS } from "../lib/nav-items";

// F7 block I (first iPhone run, installed PWA): the header sat under the status bar, page content showed below
// the floating bottom nav, and "Viac" listed real pages as "čoskoro". iPhone 14-ish viewport with its insets
// emulated through CDP, so env(safe-area-inset-*) resolves like in a standalone PWA (viewport-fit=cover).

const VIEWPORT = { width: 390, height: 844 };
const INSETS = { top: 47, bottom: 34, left: 0, right: 0 };

test.use({ viewport: VIEWPORT });

async function emulateSafeArea(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: INSETS });
}

/** A click before hydration hits a button with no React handler yet and is lost — wait for React's props. */
async function waitForHydratedViac(page: Page) {
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll("nav button")].find((el) => el.textContent?.trim() === "Viac");
    return !!button && Object.keys(button).some((key) => key.startsWith("__reactProps"));
  });
}

/**
 * Above the status-bar inset and below the home-indicator inset only the background may paint: the fixed layers
 * from the root layout / CustomBackgroundLayer ([data-background]), html and body (transparent), and no
 * theme-color tint.
 */
async function expectOnlyBackgroundInSafeAreas(page: Page, label: string) {
  const result = await page.evaluate(
    ({ insets, viewport }) => {
      const ys = [2, insets.top / 2, insets.top - 2, viewport.height - insets.bottom + 2, viewport.height - 2];
      const xs = [4, viewport.width / 2, viewport.width - 4];
      // Wrappers that paint nothing (transparent, no blur/shadow/border, no own text) may span the screen.
      const paints = (el: Element) => {
        const style = getComputedStyle(el);
        const hasOwnText = [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());
        return (
          !/rgba\(0, 0, 0, 0\)|transparent/.test(style.backgroundColor) ||
          style.backgroundImage !== "none" ||
          style.backdropFilter !== "none" ||
          style.boxShadow !== "none" ||
          parseFloat(style.borderTopWidth) > 0 ||
          ["IMG", "VIDEO", "SVG", "CANVAS", "svg"].includes(el.tagName) ||
          hasOwnText
        );
      };
      const intruders = new Set<string>();
      for (const y of ys) {
        for (const x of xs) {
          for (const el of document.elementsFromPoint(x, y)) {
            if (el === document.documentElement || el === document.body || el.closest("[data-background]")) continue;
            if (!paints(el)) continue;
            intruders.add(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} @${x},${y}`);
          }
        }
      }
      return {
        intruders: [...intruders],
        htmlBg: getComputedStyle(document.documentElement).backgroundColor,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        themeColor: document.querySelectorAll("meta[name='theme-color']").length,
      };
    },
    { insets: INSETS, viewport: VIEWPORT },
  );
  expect(result.intruders, `${label}: only the background in the safe areas`).toEqual([]);
  expect(result.htmlBg, `${label}: html paints nothing`).toBe("rgba(0, 0, 0, 0)");
  expect(result.bodyBg, `${label}: body paints nothing`).toBe("rgba(0, 0, 0, 0)");
  expect(result.themeColor, `${label}: no theme-color tint`).toBe(0);
}

test("Viac links to every page outside the bottom nav", async ({ page }) => {
  await page.goto("/");
  for (const item of BOTTOM_NAV_MORE) {
    await waitForHydratedViac(page);
    await page.getByRole("navigation", { name: "Hlavná navigácia" }).getByRole("button", { name: "Viac" }).click();
    const sheet = page.getByRole("dialog", { name: "Viac" });
    await expect(sheet.getByText("čoskoro")).toHaveCount(0);
    await sheet.getByRole("link", { name: item.label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${item.href}$`));
    await expect(sheet).toBeHidden();
    // The page behind the link renders (not the error boundary).
    await expect(page.locator("main")).not.toContainText("Stránku sa nepodarilo načítať");
  }
});

test("every page leaves the safe areas to the background and scrolls fully above the nav and + button", async ({
  page,
}) => {
  await emulateSafeArea(page);

  for (const { href } of NAV_ITEMS) {
    await page.goto(href);
    const nav = page.getByRole("navigation", { name: "Hlavná navigácia" });
    await expect(nav).toBeVisible();

    const box = await page.evaluate(() => {
      const rect = (el: Element | null) => el?.getBoundingClientRect() ?? null;
      const header = document.querySelector("header");
      return {
        header: rect(header),
        headerPosition: header ? getComputedStyle(header).position : "",
        // The header's "+" (it follows the page, so not found by its label) is desktop-only.
        headerPlusVisible: [...(header?.querySelectorAll("button:has(svg.lucide-plus)") ?? [])].some(
          (el) => el.getBoundingClientRect().width > 0,
        ),
        scroll: rect(document.querySelector("[data-shell-scroll]")),
        nav: rect(document.querySelector("nav[aria-label='Hlavná navigácia']")),
        documentScrolls: document.documentElement.scrollHeight > window.innerHeight,
      };
    });

    // Top: content scrolls in an area that starts below the status bar; the header is the first block in it,
    // scrolls away with the page and has no "+" (the floating one does that on phones).
    expect(box.scroll!.top, `${href}: scroll area starts below the status bar`).toBe(INSETS.top);
    expect(box.header!.top, `${href}: header under the status bar`).toBeGreaterThanOrEqual(INSETS.top);
    expect(box.headerPosition, `${href}: header not sticky`).not.toBe("sticky");
    expect(box.headerPlusVisible, `${href}: no "+" in the header`).toBe(false);
    await expectOnlyBackgroundInSafeAreas(page, href);

    // Bottom: the scroll area and the nav pill end where the home-indicator area begins — below them only the
    // background. The document itself never scrolls (content would slide into the safe areas).
    const homeIndicatorTop = VIEWPORT.height - INSETS.bottom;
    expect(box.scroll!.bottom, `${href}: scroll area ends above the home indicator`).toBe(homeIndicatorTop);
    expect(box.nav!.bottom, `${href}: nav pill rests on the home-indicator area`).toBe(homeIndicatorTop);
    expect(box.documentScrolls, `${href}: the document doesn't scroll`).toBe(false);

    // Scrolled to the end, the last content ends above both the nav and the + button. Wait for the page to finish
    // streaming first — content arriving after the scroll would grow below it.
    await page.waitForFunction(() => !document.querySelector("main [data-skeleton]"));
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
    await page.evaluate(() => {
      const scroll = document.querySelector("[data-shell-scroll]");
      scroll?.scrollTo(0, scroll.scrollHeight);
    });
    const contentBottom = await page.evaluate(() => {
      const main = document.querySelector("main");
      if (!main) return 0;
      let bottom = 0;
      for (const el of main.querySelectorAll("*")) {
        const rect = el.getBoundingClientRect();
        if (rect.height > 0 && rect.width > 0) bottom = Math.max(bottom, rect.bottom);
      }
      return bottom;
    });
    // Scrolled: the header went with the content, and still nothing but the background in the safe areas.
    const headerTop = await page.evaluate(() => document.querySelector("header")!.getBoundingClientRect().top);
    if (await page.evaluate(() => document.querySelector("[data-shell-scroll]")!.scrollTop > 100)) {
      expect(headerTop, `${href}: header scrolled away`).toBeLessThan(box.header!.top);
    }
    await expectOnlyBackgroundInSafeAreas(page, `${href} (scrolled)`);

    // The floating + (its label follows the page — "Nová úloha" on Úlohy…).
    const fab = await page.locator("[data-fab]").boundingBox();
    expect(contentBottom, `${href}: content ends above the nav`).toBeLessThanOrEqual(box.nav!.top);
    expect(contentBottom, `${href}: content ends above the + button`).toBeLessThanOrEqual(fab!.y);
  }
});

test("on Prehľad's first screen nothing you can tap sits under the + button", async ({ page }) => {
  await emulateSafeArea(page);
  await page.goto("/");
  await expect(page.locator("main button, main a").first()).toBeVisible();
  // Measure the settled page: every card streamed in and the entrance stagger finished.
  await page.waitForFunction(() => !document.querySelector("main [data-skeleton]"));
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  const covered = await page.evaluate(() => {
    const fab = document.querySelector("[data-fab]");
    if (!fab) return ["no + button"];
    const f = fab.getBoundingClientRect();
    return [...document.querySelectorAll("main button, main a, main [role='switch']")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top;
      })
      .map((el) => el.textContent?.trim() || el.getAttribute("aria-label") || el.tagName);
  });
  expect(covered).toEqual([]);
});

test("a phone gets the agenda already in the server HTML — no flash of the week grid", async ({ page }) => {
  const iPhone =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  const html = await (
    await page.context().request.get("/kalendar?pohlad=tyzden", { headers: { "user-agent": iPhone } })
  ).text();
  expect(html).not.toContain("Zobraziť noc");
  expect(html).not.toContain("pridať celodennú udalosť");
});

test("on a phone the calendar shows only the agenda, even when a week is asked for", async ({ page }) => {
  await page.goto("/kalendar?pohlad=tyzden");
  await page.waitForFunction(() => !document.querySelector("main [data-skeleton]"));
  // No view switch on phones (F7 block A) and none of the week grid's controls.
  await expect(page.getByRole("combobox", { name: "Zobrazenie" })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "Týždeň" })).toBeHidden();
  await expect(page.getByRole("button", { name: /Zobraziť noc/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /pridať celodennú udalosť/ })).toHaveCount(0);
});

test("Financie: rarely used sections sit under Ďalšie, and the row fades where more of it is hidden", async ({
  page,
}) => {
  await page.goto("/financie");
  const nav = page.getByRole("navigation", { name: "Financie" });
  await expect(nav.getByRole("link", { name: "Účty" })).toHaveCount(0);
  // The row is wider than a phone: its far edge fades.
  await expect.poll(() => nav.evaluate((el) => getComputedStyle(el).maskImage)).toContain("linear-gradient");

  await nav.getByRole("button", { name: "Ďalšie" }).click();
  await page.getByRole("link", { name: "Účty" }).click();
  await expect(page).toHaveURL(/\/financie\/ucty$/);
  // The open section from Ďalšie shows in the row, marked as the current page.
  await expect(nav.getByRole("link", { name: "Účty" })).toHaveAttribute("aria-current", "page");
});

test.describe("touch screen", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("small controls take taps within 44 px around them", async ({ page }) => {
    await page.goto("/financie");
    const link = page.getByRole("navigation", { name: "Financie" }).getByRole("link", { name: "Transakcie" });
    await expect(link).toBeVisible();
    // 32 px tall visually; a tap 5 px below its edge still lands on it (touch-target, F7 block A).
    const hit = await link.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const below = document.elementFromPoint(rect.left + rect.width / 2, rect.bottom + 5);
      return { height: rect.height, hit: below === el, coarse: matchMedia("(pointer: coarse)").matches };
    });
    expect(hit.coarse).toBe(true);
    expect(hit.height).toBeLessThan(44);
    expect(hit.hit).toBe(true);
  });
});

test("the + follows the page: a task on Úlohy, an event on Kalendár, a transaction elsewhere", async ({ page }) => {
  const fab = page.locator("[data-fab]");
  for (const [path, label, dialog] of [
    ["/ulohy", "Nová úloha", "Nová úloha"],
    ["/kalendar", "Nová udalosť", "Nová udalosť"],
    ["/navyky", "Nový návyk", "Nový návyk"],
    ["/ciele", "Nový cieľ", "Nový cieľ"],
    ["/financie", "Nová transakcia", "Nová transakcia"],
  ] as const) {
    await page.goto(path);
    await expect(fab).toHaveAccessibleName(label);
    // Clicks before hydration are lost: wait for React on the button.
    await page.waitForFunction(() => {
      const el = document.querySelector("[data-fab]");
      return !!el && Object.keys(el).some((key) => key.startsWith("__reactProps"));
    });
    await fab.click();
    await expect(page.getByRole("dialog", { name: dialog })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("scrolled Transakcie: the finance sub-nav never reaches the status bar", async ({ page }) => {
  await emulateSafeArea(page);
  await page.goto("/financie/transakcie");
  await page.waitForFunction(() => !document.querySelector("main [data-skeleton]"));
  // Enough height to scroll whatever the e2e user's data (the iPhone report: "after scrolling a bit").
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.style.height = "2000px";
    document.querySelector("main")!.appendChild(spacer);
  });
  const scroller = page.locator("[data-shell-scroll]");
  // The explicit clip is what holds on iOS, where masked/composited layers can escape a scroller's overflow clip.
  await expect.poll(() => scroller.evaluate((el) => getComputedStyle(el).clipPath)).toBe("inset(0px)");

  for (const y of [20, 60, 140, 400]) {
    await scroller.evaluate((el, top) => el.scrollTo(0, top), y);
    const navInStatusBar = await page.evaluate((inset) => {
      const nav = document.querySelector("nav[aria-label='Financie']");
      for (let x = 10; x < innerWidth; x += 40) {
        for (const yy of [2, inset / 2, inset - 2]) {
          if (document.elementsFromPoint(x, yy).some((el) => nav?.contains(el))) return true;
        }
      }
      return false;
    }, INSETS.top);
    expect(navInStatusBar, `scrolled ${y}px: sub-nav under the status bar`).toBe(false);
    await expectOnlyBackgroundInSafeAreas(page, `/financie/transakcie scrolled ${y}px`);
  }
});
