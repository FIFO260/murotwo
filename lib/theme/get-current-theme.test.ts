import { describe, expect, it, vi } from "vitest";

// `server-only` throws outside Next's bundler — see lib/auth/dal.test.ts.
vi.mock("server-only", () => ({}));

function mockCookies(value: string | undefined) {
  vi.doMock("next/headers", () => ({
    cookies: vi.fn(async () => ({
      get: vi.fn((name: string) => (name === "theme" && value !== undefined ? { value } : undefined)),
    })),
  }));
}

describe("getCurrentTheme", () => {
  it("returns the cookie's theme when it's a known theme id", async () => {
    vi.resetModules();
    mockCookies("amber");
    const { getCurrentTheme } = await import("@/lib/theme/get-current-theme");

    expect(await getCurrentTheme()).toBe("amber");
  });

  it("falls back to the default theme when there is no cookie", async () => {
    vi.resetModules();
    mockCookies(undefined);
    const { getCurrentTheme } = await import("@/lib/theme/get-current-theme");
    const { DEFAULT_THEME } = await import("@/lib/theme/themes");

    expect(await getCurrentTheme()).toBe(DEFAULT_THEME);
  });

  it("falls back to the default theme when the cookie holds an unknown value", async () => {
    vi.resetModules();
    mockCookies("not-a-real-theme");
    const { getCurrentTheme } = await import("@/lib/theme/get-current-theme");
    const { DEFAULT_THEME } = await import("@/lib/theme/themes");

    expect(await getCurrentTheme()).toBe(DEFAULT_THEME);
  });
});
