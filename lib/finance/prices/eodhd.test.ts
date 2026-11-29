import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));

import { fetchEodHistory, PriceProviderError } from "@/lib/finance/prices/eodhd";

// No real call and no real key: fetch is stubbed, the key is a placeholder set for these tests only.
async function kindFor(status: number) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { status })));
  try {
    await fetchEodHistory("VWCE.XETRA", "2026-11-01", "2026-11-28");
    return null;
  } catch (error) {
    return error instanceof PriceProviderError ? error.kind : "other";
  }
}

describe("fetchEodHistory error kinds", () => {
  beforeEach(() => vi.stubEnv("EODHD_API_KEY", "test-placeholder"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("calls a refused key invalid_key (401/403), so it's remembered instead of retried all day", async () => {
    expect(await kindFor(401)).toBe("invalid_key");
    expect(await kindFor(403)).toBe("invalid_key");
  });

  it("keeps the daily limit, unknown symbols and outages apart", async () => {
    expect(await kindFor(402)).toBe("rate_limited");
    expect(await kindFor(429)).toBe("rate_limited");
    expect(await kindFor(404)).toBe("not_found");
    expect(await kindFor(503)).toBe("unavailable");
  });

  it("says not_configured without a key, before any request", async () => {
    vi.stubEnv("EODHD_API_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await expect(fetchEodHistory("VWCE.XETRA", "2026-11-01", "2026-11-28")).rejects.toMatchObject({
      kind: "not_configured",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
