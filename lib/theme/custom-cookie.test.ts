import { describe, expect, it } from "vitest";

import { customThemeTokens } from "@/lib/theme/custom-colors";
import {
  CUSTOM_THEME_COOKIE,
  decodeCustomThemeCookie,
  encodeCustomThemeCookie,
  themeInitScript,
} from "@/lib/theme/custom-cookie";

/** Runs the pre-paint script against a fake document and returns what it set. */
function runScript(cookie: string) {
  const props: Record<string, string> = {};
  const attrs: Record<string, string> = {};
  const document = {
    cookie,
    documentElement: {
      setAttribute: (name: string, value: string) => (attrs[name] = value),
      style: { setProperty: (name: string, value: string) => (props[name] = value) },
    },
  };
  new Function("document", themeInitScript())(document);
  return { theme: attrs["data-theme"], props };
}

describe("custom theme cookie", () => {
  it("round-trips a pair into the same tokens customThemeTokens gives", () => {
    const value = encodeCustomThemeCookie("#e11d48", "#c6f432");
    expect(value).toMatch(/^[0-9a-f]{6}(\.[0-9a-f]{6}){3}$/);
    const decoded = decodeCustomThemeCookie(value)!;
    expect(decoded.colors).toEqual(["#e11d48", "#c6f432"]);
    expect(decoded.tokens).toEqual(customThemeTokens("#e11d48", "#c6f432"));
  });

  it("rejects anything that isn't four bare hex parts", () => {
    const malformed = [undefined, "", "e11d48.c6f432", "E11D48.c6f432.0a0a10.e83a60", "e11d48.c6f432.0a0a10.e83a60;x"];
    for (const bad of malformed) {
      expect(decodeCustomThemeCookie(bad)).toBeNull();
    }
  });
});

describe("themeInitScript", () => {
  it("stamps a built-in theme and sets no colours", () => {
    expect(runScript("a=1; theme=amber")).toEqual({ theme: "amber", props: {} });
  });

  it("sets the custom tokens exactly as the server decodes them", () => {
    const value = encodeCustomThemeCookie("#e11d48", "#c6f432");
    const result = runScript(`theme=custom; ${CUSTOM_THEME_COOKIE}=${value}; other=x`);
    expect(result.theme).toBe("custom");
    expect(result.props).toEqual(decodeCustomThemeCookie(value)!.tokens);
  });

  it("stays on the default when the custom colours are missing or malformed", () => {
    expect(runScript("theme=custom")).toEqual({ theme: undefined, props: {} });
    expect(runScript(`theme=custom; ${CUSTOM_THEME_COOKIE}=zz;`)).toEqual({ theme: undefined, props: {} });
  });

  it("does nothing without a theme cookie", () => {
    expect(runScript("")).toEqual({ theme: undefined, props: {} });
  });
});
