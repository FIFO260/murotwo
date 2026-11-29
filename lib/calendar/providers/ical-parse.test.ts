import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { parseICalEvents } from "@/lib/calendar/providers/ical-parse";
import { ProviderError } from "@/lib/calendar/providers/types";

const fixture = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");

function calendar(...events: string[]): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//test//EN", ...events, "END:VCALENDAR"].join("\r\n");
}

function vevent(lines: string[]): string {
  return ["BEGIN:VEVENT", "DTSTAMP:20261101T000000Z", ...lines, "END:VEVENT"].join("\r\n");
}

const november = { startISO: "2026-11-01", endISO: "2026-12-01" };

describe("parseICalEvents — iCloud timetable", () => {
  const events = parseICalEvents(fixture("icloud-rozvrh.ics"), { startISO: "2026-10-19", endISO: "2026-11-09" });
  const lectures = events.filter((event) => event.icalUid === "algo-2026@fri");

  it("keeps 8:00 at 8:00 across the DST change, applies EXDATE, override and cancellation", () => {
    expect(lectures.map((event) => [event.title, event.startAt, event.endAt])).toEqual([
      ["Algoritmy", "2026-10-19T06:00:00.000Z", "2026-10-19T07:30:00.000Z"],
      ["Algoritmy", "2026-10-21T06:00:00.000Z", "2026-10-21T07:30:00.000Z"],
      // 26. 10. moved to 10:00 CET; 28. 10. excluded; 2. 11. cancelled (UTC recurrence id).
      ["Algoritmy (presunuté)", "2026-10-26T09:00:00.000Z", "2026-10-26T10:30:00.000Z"],
      ["Algoritmy", "2026-11-04T07:00:00.000Z", "2026-11-04T08:30:00.000Z"],
    ]);
  });

  it("gives occurrences stable unique ids and carries the details", () => {
    expect(new Set(lectures.map((event) => event.externalId)).size).toBe(4);
    expect(lectures[0].externalId).toMatch(/^algo-2026@fri::\d+$/);
    expect(lectures[0]).toMatchObject({ location: "RA 323", url: "https://vzdelavanie.example.edu/algoritmy" });
    expect(lectures[2]).toMatchObject({ location: "RA 101" });
  });

  it("leaves out events outside the window", () => {
    expect(events.some((event) => event.icalUid === "skuskove@fri")).toBe(false);
    const december = parseICalEvents(fixture("icloud-rozvrh.ics"), { startISO: "2026-12-14", endISO: "2026-12-28" });
    expect(december.map((event) => [event.title, event.startDate ?? event.startAt, event.endDate])).toEqual([
      ["Algoritmy", "2026-12-14T07:00:00.000Z", null],
      // UNTIL 16. 12. 23:59:59 UTC includes Wednesday the 16th.
      ["Algoritmy", "2026-12-16T07:00:00.000Z", null],
      ["Skúškové obdobie", "2026-12-21", "2026-12-24"],
    ]);
  });
});

describe("parseICalEvents — time zones", () => {
  it("reads UTC, floating (as Bratislava) and other IANA zones", () => {
    const events = parseICalEvents(
      calendar(
        vevent(["UID:utc", "DTSTART:20261110T120000Z", "DTEND:20261110T130000Z", "SUMMARY:UTC"]),
        vevent(["UID:floating", "DTSTART:20261110T120000", "DTEND:20261110T130000", "SUMMARY:Floating"]),
        vevent([
          "UID:ny",
          "DTSTART;TZID=America/New_York:20261110T090000",
          "DTEND;TZID=America/New_York:20261110T100000",
          "SUMMARY:NY",
        ]),
        vevent([
          "UID:prefixed",
          "DTSTART;TZID=/citadel.org/20250101_1/Europe/London:20261110T090000",
          "DURATION:PT45M",
          "SUMMARY:Prefixed",
        ]),
      ),
      november,
    );
    expect(events.map((event) => [event.externalId, event.startAt, event.endAt])).toEqual([
      ["utc", "2026-11-10T12:00:00.000Z", "2026-11-10T13:00:00.000Z"],
      ["floating", "2026-11-10T11:00:00.000Z", "2026-11-10T12:00:00.000Z"],
      ["ny", "2026-11-10T14:00:00.000Z", "2026-11-10T15:00:00.000Z"],
      ["prefixed", "2026-11-10T09:00:00.000Z", "2026-11-10T09:45:00.000Z"],
    ]);
  });

  it("uses the file's VTIMEZONE for a non-IANA zone name (Outlook)", () => {
    const outlookZone = [
      "BEGIN:VTIMEZONE",
      "TZID:Central Europe Standard Time",
      "BEGIN:STANDARD",
      "DTSTART:16010101T030000",
      "TZOFFSETFROM:+0200",
      "TZOFFSETTO:+0100",
      "RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10",
      "END:STANDARD",
      "BEGIN:DAYLIGHT",
      "DTSTART:16010101T020000",
      "TZOFFSETFROM:+0100",
      "TZOFFSETTO:+0200",
      "RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3",
      "END:DAYLIGHT",
      "END:VTIMEZONE",
    ].join("\r\n");
    const [event] = parseICalEvents(
      calendar(
        outlookZone,
        vevent([
          "UID:outlook",
          "DTSTART;TZID=Central Europe Standard Time:20261110T090000",
          "DTEND;TZID=Central Europe Standard Time:20261110T100000",
          "SUMMARY:Porada",
        ]),
      ),
      november,
    );
    expect([event.startAt, event.endAt]).toEqual(["2026-11-10T08:00:00.000Z", "2026-11-10T09:00:00.000Z"]);
  });
});

describe("parseICalEvents — shapes", () => {
  it("keeps only http(s) event links", () => {
    const urls = ["https://example.com/a", "http://example.com/b", "javascript:alert(1)", "data:text/html,x", "nie url"];
    const events = parseICalEvents(
      calendar(
        ...urls.map((url, index) =>
          vevent([`UID:link-${index}`, "DTSTART;VALUE=DATE:20261117", "SUMMARY:Odkaz", `URL:${url}`]),
        ),
      ),
      november,
    );
    expect(events.map((event) => event.url)).toEqual(["https://example.com/a", "http://example.com/b", null, null, null]);
  });

  it("handles all-day events with and without an end", () => {
    const events = parseICalEvents(
      calendar(
        vevent(["UID:one", "DTSTART;VALUE=DATE:20261117", "SUMMARY:Sviatok"]),
        vevent(["UID:three", "DTSTART;VALUE=DATE:20261130", "DTEND;VALUE=DATE:20261203", "SUMMARY:Výlet"]),
      ),
      november,
    );
    expect(events.map((event) => [event.allDay, event.startDate, event.endDate, event.startAt])).toEqual([
      [true, "2026-11-17", "2026-11-18", null],
      [true, "2026-11-30", "2026-12-03", null],
    ]);
  });

  it("keeps zero-length reminders and an occurrence that started before the window", () => {
    const events = parseICalEvents(
      calendar(
        vevent(["UID:reminder", "DTSTART:20261105T090000Z", "SUMMARY:Pripomienka"]),
        vevent([
          "UID:overnight",
          "DTSTART;TZID=Europe/Bratislava:20261031T220000",
          "DTEND;TZID=Europe/Bratislava:20261101T020000",
          "SUMMARY:Cez polnoc",
        ]),
      ),
      november,
    );
    expect(events.map((event) => [event.externalId, event.startAt, event.endAt])).toEqual([
      ["reminder", "2026-11-05T09:00:00.000Z", "2026-11-05T09:00:00.000Z"],
      ["overnight", "2026-10-31T21:00:00.000Z", "2026-11-01T01:00:00.000Z"],
    ]);
  });

  it("expands COUNT from the series start, not from the window", () => {
    const events = parseICalEvents(
      calendar(
        vevent([
          "UID:count",
          "DTSTART;TZID=Europe/Bratislava:20261026T180000",
          "DTEND;TZID=Europe/Bratislava:20261026T190000",
          "RRULE:FREQ=DAILY;COUNT=10",
          "SUMMARY:Kurz",
        ]),
      ),
      november,
    );
    // 26. 10. – 4. 11.: the first six are in October.
    expect(events.map((event) => event.startAt)).toEqual([
      "2026-11-01T17:00:00.000Z",
      "2026-11-02T17:00:00.000Z",
      "2026-11-03T17:00:00.000Z",
      "2026-11-04T17:00:00.000Z",
    ]);
  });

  it("shows an override moved into the window and one sent without its master", () => {
    const events = parseICalEvents(
      calendar(
        vevent([
          "UID:monthly",
          "DTSTART:20261215T100000Z",
          "DTEND:20261215T110000Z",
          "RRULE:FREQ=MONTHLY;COUNT=3",
          "SUMMARY:Mesačne",
        ]),
        vevent([
          "UID:monthly",
          "RECURRENCE-ID:20270115T100000Z",
          "DTSTART:20261120T100000Z",
          "DTEND:20261120T110000Z",
          "SUMMARY:Presunuté dopredu",
        ]),
        vevent([
          "UID:invite",
          "RECURRENCE-ID;TZID=Europe/Bratislava:20261112T140000",
          "DTSTART;TZID=Europe/Bratislava:20261112T150000",
          "DTEND;TZID=Europe/Bratislava:20261112T160000",
          "SUMMARY:Pozvánka",
        ]),
      ),
      november,
    );
    expect(events.map((event) => [event.title, event.startAt])).toEqual([
      ["Presunuté dopredu", "2026-11-20T10:00:00.000Z"],
      ["Pozvánka", "2026-11-12T14:00:00.000Z"],
    ]);
  });

  it("skips cancelled events and events without UID or start", () => {
    const events = parseICalEvents(
      calendar(
        vevent(["UID:cancelled", "STATUS:CANCELLED", "DTSTART:20261110T120000Z", "SUMMARY:Zrušené"]),
        vevent(["DTSTART:20261110T120000Z", "SUMMARY:Bez UID"]),
        vevent(["UID:no-start", "SUMMARY:Bez začiatku"]),
        vevent(["UID:ok", "DTSTART:20261110T120000Z"]),
      ),
      november,
    );
    // Missing SUMMARY → empty title; the sync engine names it "(bez názvu)".
    expect(events.map((event) => [event.externalId, event.title])).toEqual([["ok", ""]]);
  });

  it("stops expanding an endless series at the window", () => {
    const events = parseICalEvents(
      calendar(vevent(["UID:forever", "DTSTART:20200101T000000Z", "RRULE:FREQ=HOURLY", "SUMMARY:Každú hodinu"])),
      { startISO: "2026-11-10", endISO: "2026-11-11" },
    );
    expect(events).toHaveLength(24);
  });

  it("rejects text that isn't iCalendar", () => {
    expect(() => parseICalEvents("<html>404</html>", november)).toThrow(ProviderError);
    expect(() => parseICalEvents("BEGIN:VCARD\r\nVERSION:4.0\r\nEND:VCARD", november)).toThrow(ProviderError);
  });
});
