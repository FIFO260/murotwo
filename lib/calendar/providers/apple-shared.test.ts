import { describe, expect, it } from "vitest";

import {
  appleOnly,
  appleConnectError,
  davErrorToProviderError,
  isAppleCalDavUrl,
  normalizeAppPassword,
  parseAppleCredentials,
  serializeAppleCredentials,
} from "@/lib/calendar/providers/apple-shared";
import { ProviderError } from "@/lib/calendar/providers/types";

describe("normalizeAppPassword", () => {
  it("accepts the xxxx-xxxx-xxxx-xxxx shape, with or without dashes and spaces", () => {
    expect(normalizeAppPassword("abcd-efgh-ijkl-mnop")).toBe("abcd-efgh-ijkl-mnop");
    expect(normalizeAppPassword(" ABCD EFGH IJKL MNOP ")).toBe("abcd-efgh-ijkl-mnop");
    expect(normalizeAppPassword("abcdefghijklmnop")).toBe("abcd-efgh-ijkl-mnop");
  });

  it("rejects what looks like a normal Apple ID password", () => {
    expect(normalizeAppPassword("MojeHeslo123!")).toBeNull();
    expect(normalizeAppPassword("abcd-efgh-ijkl")).toBeNull();
    expect(normalizeAppPassword("")).toBeNull();
  });
});

describe("Apple credentials", () => {
  it("round-trips", () => {
    const credentials = { appleId: "filip@example.com", appPassword: "abcd-efgh-ijkl-mnop" };
    expect(parseAppleCredentials(serializeAppleCredentials(credentials))).toEqual(credentials);
  });

  it("asks for a reconnect when the stored text is unusable", () => {
    for (const text of ["", "null", "{}", '{"appleId":1}', "not json"]) {
      expect(() => parseAppleCredentials(text), text).toThrow(ProviderError);
    }
  });
});

describe("davErrorToProviderError", () => {
  it.each([
    [new Error("Invalid credentials: PROPFIND https://caldav.icloud.com returned 401 Unauthorized"), "auth"],
    [new Error("fetchCalendars: 403 Forbidden"), "auth"],
    [new Error("Collection query failed: 429 Too Many Requests"), "rate_limited"],
    [new Error("Collection query failed: 503 Service Unavailable. Raw response: <html>"), "unavailable"],
    [new TypeError("fetch failed"), "unavailable"],
    [Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }), "unavailable"],
    [new Error("cannot find principalUrl"), "invalid_response"],
  ])("%s → %s", (error, kind) => {
    expect(davErrorToProviderError(error).kind).toBe(kind);
  });
});

describe("isAppleCalDavUrl", () => {
  it("allows only https iCloud hosts", () => {
    expect(isAppleCalDavUrl(new URL("https://caldav.icloud.com/"))).toBe(true);
    expect(isAppleCalDavUrl(new URL("https://p52-caldav.icloud.com/123/calendars/"))).toBe(true);
    expect(isAppleCalDavUrl(new URL("http://caldav.icloud.com/"))).toBe(false);
    expect(isAppleCalDavUrl(new URL("https://icloud.com.evil.example/"))).toBe(false);
    expect(isAppleCalDavUrl(new URL("https://169.254.169.254/"))).toBe(false);
  });
});

describe("appleConnectError", () => {
  it("points to the app-specific password on rejected credentials", () => {
    expect(appleConnectError(new Error("Invalid credentials: … 401 Unauthorized"))).toContain("heslo pre aplikácie");
    expect(appleConnectError(new TypeError("fetch failed"))).toContain("neodpovedá");
  });
});

describe("appleOnly fetch", () => {
  function fakeFetch(routes: Record<string, Response>) {
    const calls: { url: string; method: string | undefined; body: unknown }[] = [];
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : input.toString();
      calls.push({ url, method: init?.method, body: init?.body });
      return routes[url]?.clone() ?? new Response("ok", { status: 200 });
    }) as typeof fetch;
    return { fetchImpl, calls };
  }
  const redirect = (status: number, location: string) => new Response(null, { status, headers: { location } });

  it("refuses non-Apple and non-https URLs before any request", async () => {
    const { fetchImpl, calls } = fakeFetch({});
    const guarded = appleOnly(fetchImpl, 1000);
    await expect(guarded("https://evil.example/")).rejects.toBeInstanceOf(ProviderError);
    await expect(guarded("http://caldav.icloud.com/")).rejects.toBeInstanceOf(ProviderError);
    expect(calls).toEqual([]);
  });

  it("follows Apple redirects and re-checks every hop", async () => {
    const { fetchImpl, calls } = fakeFetch({
      "https://caldav.icloud.com/": redirect(301, "https://p42-caldav.icloud.com/1/"),
    });
    const response = await appleOnly(fetchImpl, 1000)("https://caldav.icloud.com/", { method: "PROPFIND", body: "<x/>" });
    expect(response.status).toBe(200);
    expect(calls.map((call) => [call.url, call.method, call.body])).toEqual([
      ["https://caldav.icloud.com/", "PROPFIND", "<x/>"],
      ["https://p42-caldav.icloud.com/1/", "PROPFIND", "<x/>"],
    ]);
  });

  it("refuses a redirect that leaves Apple", async () => {
    const { fetchImpl, calls } = fakeFetch({
      "https://caldav.icloud.com/": redirect(302, "http://169.254.169.254/latest/meta-data/"),
    });
    await expect(appleOnly(fetchImpl, 1000)("https://caldav.icloud.com/")).rejects.toBeInstanceOf(ProviderError);
    expect(calls).toHaveLength(1);
  });

  it("turns a 303 into a GET without body and stops after three redirects", async () => {
    const a = fakeFetch({ "https://caldav.icloud.com/": redirect(303, "/next") });
    await appleOnly(a.fetchImpl, 1000)("https://caldav.icloud.com/", { method: "REPORT", body: "<x/>" });
    expect(a.calls[1]).toEqual({ url: "https://caldav.icloud.com/next", method: "GET", body: undefined });

    const loop = fakeFetch({ "https://caldav.icloud.com/": redirect(307, "https://caldav.icloud.com/") });
    await expect(appleOnly(loop.fetchImpl, 1000)("https://caldav.icloud.com/")).rejects.toBeInstanceOf(ProviderError);
    expect(loop.calls).toHaveLength(4);
  });

  it("hands 3xx back untouched when the caller follows redirects itself", async () => {
    const { fetchImpl, calls } = fakeFetch({
      "https://caldav.icloud.com/": redirect(301, "https://evil.example/"),
    });
    const response = await appleOnly(fetchImpl, 1000)("https://caldav.icloud.com/", { redirect: "manual" });
    expect(response.status).toBe(301);
    expect(calls).toHaveLength(1);
  });
});
