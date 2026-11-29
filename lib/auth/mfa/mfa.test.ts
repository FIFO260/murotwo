import { describe, expect, it } from "vitest";

import { enrollErrorMessage, totpErrorMessage } from "@/lib/auth/mfa/errors";
import {
  signInCodeSchema,
  startTotpEnrollmentSchema,
  totpCodeSchema,
  totpIssuer,
  verifyTotpSchema,
} from "@/lib/auth/mfa/schemas";

const FACTOR_ID = "3f0c2b1a-9d8e-4c7b-a6f5-e4d3c2b1a098";

describe("totpCodeSchema", () => {
  it("accepts six digits, also with spaces from copying", () => {
    expect(totpCodeSchema.parse("123456")).toBe("123456");
    expect(totpCodeSchema.parse(" 123 456 ")).toBe("123456");
  });

  it("rejects anything else", () => {
    for (const code of ["", "12345", "1234567", "12a456", "１２３４５６"]) {
      expect(totpCodeSchema.safeParse(code).success, code).toBe(false);
    }
  });
});

describe("verifyTotpSchema / startTotpEnrollmentSchema", () => {
  it("needs a factor uuid", () => {
    expect(verifyTotpSchema.safeParse({ factorId: FACTOR_ID, code: "000000" }).success).toBe(true);
    expect(verifyTotpSchema.safeParse({ factorId: "x", code: "000000" }).success).toBe(false);
  });

  it("trims and bounds the factor name", () => {
    expect(startTotpEnrollmentSchema.parse({ friendlyName: "  Telefón " })).toEqual({ friendlyName: "Telefón" });
    expect(startTotpEnrollmentSchema.safeParse({ friendlyName: "   " }).success).toBe(false);
    expect(startTotpEnrollmentSchema.safeParse({ friendlyName: "x".repeat(41) }).success).toBe(false);
  });
});

describe("sign-in code and issuer", () => {
  it("needs only the code — no factor choice", () => {
    expect(signInCodeSchema.parse({ code: "123 456" })).toEqual({ code: "123456" });
    expect(signInCodeSchema.safeParse({ code: "12345" }).success).toBe(false);
  });

  it("names the factor in the authenticator's issuer so entries differ", () => {
    expect(totpIssuer(" Telefón ")).toBe("Life Dashboard · Telefón");
    expect(totpIssuer("Záloha")).not.toBe(totpIssuer("Telefón"));
  });
});

describe("MFA error messages", () => {
  it("never tells why a code was refused, except rate limiting", () => {
    expect(totpErrorMessage({ code: "mfa_verification_failed", status: 422 })).toBe("Kód nesedí alebo vypršal.");
    expect(totpErrorMessage({ code: "mfa_factor_not_found", status: 404 })).toBe("Kód nesedí alebo vypršal.");
    expect(totpErrorMessage({ status: 429 })).toBe("Príliš veľa pokusov, skús to o chvíľu.");
    expect(totpErrorMessage(null)).toBe("Kód nesedí alebo vypršal.");
  });

  it("explains enrollment problems the user can act on", () => {
    expect(enrollErrorMessage({ code: "mfa_factor_name_conflict" })).toBe("Faktor s týmto názvom už máš.");
    expect(enrollErrorMessage({ code: "insufficient_aal" })).toBe("Najprv sa over kódom z existujúceho faktora.");
    expect(enrollErrorMessage({ code: "unexpected_failure" })).toBe("Overovanie sa nepodarilo nastaviť.");
  });
});
