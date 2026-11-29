import { randomBytes } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// `server-only` throws outside Next's bundler — see lib/auth/dal.test.ts.
vi.mock("server-only", () => ({}));

import { decryptSecret, encryptSecret, rewrapSecret } from "@/lib/crypto/secrets";

const context = { userId: "user-1", sourceId: "source-1" };

describe("secrets", () => {
  beforeEach(() => {
    vi.stubEnv("ENCRYPTION_KEY", randomBytes(32).toString("base64"));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("round-trips, including Slovak diacritics", () => {
    const secret = "https://p01-caldav.icloud.com/čšž?token=abc";
    expect(decryptSecret(encryptSecret(secret, context), context)).toBe(secret);
  });

  it("uses the v1 format and a fresh IV every time", () => {
    const a = encryptSecret("same", context);
    const b = encryptSecret("same", context);
    expect(a).toMatch(/^v1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain("same");
  });

  it("refuses a ciphertext moved to another source or user", () => {
    const payload = encryptSecret("token", context);
    expect(() => decryptSecret(payload, { ...context, sourceId: "source-2" })).toThrow("Secret could not be decrypted.");
    expect(() => decryptSecret(payload, { ...context, userId: "user-2" })).toThrow("Secret could not be decrypted.");
  });

  it("refuses tampered data", () => {
    const [version, iv, tag, ciphertext] = encryptSecret("token", context).split(":");
    const flipped = Buffer.from(ciphertext, "base64");
    flipped[0] ^= 1;
    expect(() => decryptSecret([version, iv, tag, flipped.toString("base64")].join(":"), context)).toThrow(
      "Secret could not be decrypted.",
    );
  });

  it("refuses a different key", () => {
    const payload = encryptSecret("token", context);
    vi.stubEnv("ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    expect(() => decryptSecret(payload, context)).toThrow("Secret could not be decrypted.");
  });

  it("rejects unknown formats", () => {
    expect(() => decryptSecret("v2:a:b:c", context)).toThrow("Unsupported secret format.");
    expect(() => decryptSecret("plain", context)).toThrow("Unsupported secret format.");
  });

  it("validates the key without echoing it", () => {
    vi.stubEnv("ENCRYPTION_KEY", "");
    expect(() => encryptSecret("x", context)).toThrow("ENCRYPTION_KEY is not set");
    vi.stubEnv("ENCRYPTION_KEY", "too-short");
    expect(() => encryptSecret("x", context)).toThrow("ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
  });
});

describe("secrets key rotation", () => {
  const oldKey = randomBytes(32).toString("base64");
  const newKey = randomBytes(32).toString("base64");

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function encryptedWithOldKey(plaintext: string) {
    vi.stubEnv("ENCRYPTION_KEY", oldKey);
    const payload = encryptSecret(plaintext, context);
    vi.stubEnv("ENCRYPTION_KEY", newKey);
    vi.stubEnv("ENCRYPTION_KEY_PREVIOUS", oldKey);
    return payload;
  }

  it("decrypts with the previous key during a rotation", () => {
    expect(decryptSecret(encryptedWithOldKey("token"), context)).toBe("token");
  });

  it("re-encrypts with the current key only what still needs the previous one", () => {
    const rewrapped = rewrapSecret(encryptedWithOldKey("token"), context);
    expect(rewrapped).not.toBeNull();
    expect(rewrapSecret(rewrapped!, context)).toBeNull();

    // Without the previous key the rewrapped secret still opens — the old one doesn't.
    vi.stubEnv("ENCRYPTION_KEY_PREVIOUS", "");
    expect(decryptSecret(rewrapped!, context)).toBe("token");
  });

  it("encrypts with the current key, never the previous", () => {
    encryptedWithOldKey("x");
    const payload = encryptSecret("fresh", context);
    vi.stubEnv("ENCRYPTION_KEY_PREVIOUS", "");
    expect(decryptSecret(payload, context)).toBe("fresh");
  });

  it("fails when neither key fits, and the previous key still binds to its row", () => {
    const payload = encryptedWithOldKey("token");
    expect(() => decryptSecret(payload, { ...context, sourceId: "source-2" })).toThrow("Secret could not be decrypted.");
    vi.stubEnv("ENCRYPTION_KEY_PREVIOUS", randomBytes(32).toString("base64"));
    expect(() => decryptSecret(payload, context)).toThrow("Secret could not be decrypted.");
    expect(() => rewrapSecret(payload, context)).toThrow("Secret could not be decrypted.");
  });

  it("validates the previous key without echoing it", () => {
    vi.stubEnv("ENCRYPTION_KEY", newKey);
    vi.stubEnv("ENCRYPTION_KEY_PREVIOUS", "not-a-key");
    const payload = encryptSecret("x", context);
    // The current key opens it — the malformed previous one is never needed.
    expect(decryptSecret(payload, context)).toBe("x");
    vi.stubEnv("ENCRYPTION_KEY", randomBytes(32).toString("base64"));
    expect(() => decryptSecret(payload, context)).toThrow("ENCRYPTION_KEY_PREVIOUS must be 32 bytes, base64-encoded.");
    expect(() => decryptSecret(payload, context)).not.toThrow("not-a-key");
  });
});
