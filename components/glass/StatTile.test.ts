import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { StatTile } from "@/components/glass/StatTile";

// The figure must be right before any script runs: the GSAP count-up is
// decoration, and a tween that never starts (background tab) or is cut short
// left "0,00 €" on /financie/platby (the owner, 25. 11. 2026).
describe("StatTile", () => {
  it("renders the real value into the HTML, not the count-up's starting 0", () => {
    const html = renderToStaticMarkup(createElement(StatTile, { label: "Mesačné fixné náklady", value: 65000, format: "eur" }));
    expect(html).toContain("650,00 €");
    expect(html).not.toContain(">0,00\u00a0€<");
  });

  it("formats plain numbers too", () => {
    expect(renderToStaticMarkup(createElement(StatTile, { label: "Počet", value: 7 }))).toContain(">7<");
  });
});
