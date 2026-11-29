import { describe, expect, it } from "vitest";

import { sourceTitle } from "@/lib/calendar/sources/title";
import type { CalendarSourceView } from "@/lib/calendar/sources/types";

const ics = (overrides: Partial<CalendarSourceView> = {}): CalendarSourceView => ({
  id: "s1",
  provider: "ics",
  accountLabel: "https://example.org/…/basic.ics",
  displayName: null,
  enabled: true,
  status: "connected",
  lastError: null,
  lastSyncedAt: null,
  calendars: [
    { id: "c1", name: "Rozvrh 2026", enabled: true, colorKey: null, color: "#000" } as CalendarSourceView["calendars"][number],
  ],
  ...overrides,
});

describe("sourceTitle", () => {
  it("prefers the user's own name (F7 block L)", () => {
    expect(sourceTitle(ics({ displayName: "Škola" }))).toBe("Škola");
  });

  it("falls back to the feed's calendar name, then the masked link", () => {
    expect(sourceTitle(ics())).toBe("Rozvrh 2026");
    expect(sourceTitle(ics({ calendars: [] }))).toBe("https://example.org/…/basic.ics");
  });
});
