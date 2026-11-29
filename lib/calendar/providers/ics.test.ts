import { beforeEach, describe, expect, it, vi } from "vitest";

// `server-only` throws outside Next's bundler — see lib/auth/dal.test.ts.
vi.mock("server-only", () => ({}));
const fetchPublicText = vi.hoisted(() => vi.fn());
vi.mock("@/lib/net/fetch-public", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/net/fetch-public")>()),
  fetchPublicText,
}));

import { describeIcsFeed, icsProvider } from "@/lib/calendar/providers/ics";
import { ProviderError } from "@/lib/calendar/providers/types";
import { BlockedUrlError, ResponseTooLargeError } from "@/lib/net/fetch-public";

const FEED = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-CALNAME:Rozvrh\\, ZS 2026",
  "X-APPLE-CALENDAR-COLOR:#34AADCFF",
  "BEGIN:VEVENT",
  "UID:a",
  "DTSTAMP:20261101T000000Z",
  "DTSTART:20261110T080000Z",
  "DTEND:20261110T090000Z",
  "SUMMARY:Prednáška",
  "X-WR-CALNAME:not the calendar name",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

const url = "https://p52-caldav.icloud.com/published/2/secret";
const window = { startISO: "2026-11-01", endISO: "2026-12-01" };

describe("describeIcsFeed", () => {
  it("reads the calendar name and colour from the header only", () => {
    expect(describeIcsFeed(FEED, "fallback")).toEqual({
      externalId: "feed",
      name: "Rozvrh, ZS 2026",
      color: "#34AADC",
      primary: true,
    });
  });

  it("falls back to the host name", () => {
    expect(describeIcsFeed("BEGIN:VCALENDAR\r\nEND:VCALENDAR", "rozvrh.example.edu").name).toBe("rozvrh.example.edu");
  });
});

describe("icsProvider", () => {
  beforeEach(() => {
    fetchPublicText.mockReset();
  });

  it("downloads the feed once per session for the list and the events", async () => {
    fetchPublicText.mockResolvedValue({ status: 200, text: FEED });
    const session = icsProvider.open(url);
    expect((await session.listCalendars())[0].name).toBe("Rozvrh, ZS 2026");
    const events = await session.fetchEvents({ id: "c", externalId: "feed", mapping: null }, window);
    expect(events.map((event) => event.title)).toEqual(["Prednáška"]);
    expect(fetchPublicText).toHaveBeenCalledTimes(1);
    expect(session.updatedCredentials()).toBeNull();
  });

  it.each([
    [{ status: 404, text: "" }, "gone"],
    [{ status: 410, text: "" }, "gone"],
    [{ status: 403, text: "" }, "gone"],
    [{ status: 429, text: "" }, "rate_limited"],
    [{ status: 503, text: "" }, "unavailable"],
  ])("maps HTTP %o to %s", async (response, kind) => {
    fetchPublicText.mockResolvedValue(response);
    await expect(icsProvider.open(url).listCalendars()).rejects.toMatchObject({ kind });
  });

  it.each([
    ["BlockedUrlError", () => new BlockedUrlError(), "gone"],
    ["ResponseTooLargeError", () => new ResponseTooLargeError(), "invalid_response"],
    ["a DNS failure", () => Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }), "unavailable"],
  ])("maps %s", async (_name, makeError, kind) => {
    fetchPublicText.mockImplementation(async () => {
      throw makeError();
    });
    const failure = await icsProvider.open(url).listCalendars().catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(ProviderError);
    expect(failure).toMatchObject({ kind });
    expect(String((failure as Error).message)).not.toContain("secret");
  });

  it("rejects a page that isn't a calendar", async () => {
    fetchPublicText.mockResolvedValue({ status: 200, text: "<html>Login</html>" });
    const session = icsProvider.open(url);
    await expect(session.fetchEvents({ id: "c", externalId: "feed", mapping: null }, window)).rejects.toMatchObject({
      kind: "invalid_response",
    });
  });
});
