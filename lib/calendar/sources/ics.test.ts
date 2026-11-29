import { describe, expect, it } from "vitest";

import { ProviderError } from "@/lib/calendar/providers/types";
import { icsConnectError, maskIcsUrl, normalizeIcsUrl } from "@/lib/calendar/sources/ics";

describe("normalizeIcsUrl", () => {
  it("turns webcal links into https", () => {
    expect(normalizeIcsUrl("  webcal://p52-caldav.icloud.com/published/2/MTIz  ")?.href).toBe(
      "https://p52-caldav.icloud.com/published/2/MTIz",
    );
    expect(normalizeIcsUrl("WEBCALS://example.com/a.ics")?.href).toBe("https://example.com/a.ics");
  });

  it("keeps https links, drops the fragment", () => {
    expect(normalizeIcsUrl("https://rozvrh.example.edu/ics?token=abc#x")?.href).toBe(
      "https://rozvrh.example.edu/ics?token=abc",
    );
  });

  it("rejects other schemes and garbage", () => {
    for (const input of ["http://example.com/a.ics", "file:///etc/passwd", "ftp://x/y", "rozvrh.ics", "", "https://"]) {
      expect(normalizeIcsUrl(input), input).toBeNull();
    }
  });
});

describe("maskIcsUrl", () => {
  it("shows only the host and the last 4 characters", () => {
    const url = new URL("https://p52-caldav.icloud.com/published/2/MTIzNDU2Nzg5MGFiY2RlZg");
    expect(maskIcsUrl(url)).toBe("p52-caldav.icloud.com/…RlZg");
    expect(maskIcsUrl(url)).not.toContain("MTIz");
    expect(maskIcsUrl(new URL("https://rozvrh.example.edu/ics?token=secret1234"))).toBe("rozvrh.example.edu/…1234");
    expect(maskIcsUrl(new URL("https://example.com/"))).toBe("example.com");
    expect(maskIcsUrl(new URL("https://example.com/feeds/x9Kq2Lm.ics"))).toBe("example.com/…q2Lm");
  });
});

describe("icsConnectError", () => {
  it("explains each failure without details from the server", () => {
    expect(icsConnectError(new ProviderError("gone"))).toContain("server ho odmietol");
    expect(icsConnectError(new ProviderError("invalid_response"))).toContain("formáte .ics");
    expect(icsConnectError(new ProviderError("unavailable"))).toContain("neodpovedá");
    expect(icsConnectError(new Error("ECONNREFUSED 10.0.0.1"))).toBe("Odber sa nepodarilo pridať.");
  });
});
