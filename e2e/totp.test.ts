import { describe, expect, it } from "vitest";

import { base32Decode, msLeftInWindow, totp } from "./totp";

// RFC 6238 Appendix B, SHA-1 seed "12345678901234567890" — the reference
// codes are 8 digits; a 6-digit code is their last six.
const RFC_SEED = Buffer.from("12345678901234567890", "ascii");
const RFC_VECTORS: [number, string][] = [
  [59, "94287082"],
  [1111111109, "07081804"],
  [1111111111, "14050471"],
  [1234567890, "89005924"],
  [2000000000, "69279037"],
  [20000000000, "65353130"],
];

describe("totp", () => {
  it("matches the RFC 6238 SHA-1 test vectors", () => {
    for (const [seconds, expected] of RFC_VECTORS) {
      expect(totp(RFC_SEED, seconds * 1000, 8), String(seconds)).toBe(expected);
      expect(totp(RFC_SEED, seconds * 1000), String(seconds)).toBe(expected.slice(-6));
    }
  });

  it("decodes base32 the way authenticator apps do", () => {
    expect(base32Decode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ")).toEqual(RFC_SEED);
    expect(base32Decode("gezd gnbv gy3t qojq gezd gnbv gy3t qojq")).toEqual(RFC_SEED);
    expect(() => base32Decode("NOT-BASE32!")).toThrow();
  });

  it("knows how much of the 30 s window is left", () => {
    expect(msLeftInWindow(0)).toBe(30_000);
    expect(msLeftInWindow(29_000)).toBe(1_000);
    expect(msLeftInWindow(31_500)).toBe(28_500);
  });
});
