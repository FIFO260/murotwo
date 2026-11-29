import { createHmac } from "node:crypto";

/**
 * RFC 6238 TOTP (HMAC-SHA1, 30 s, 6 digits) — what Supabase and every
 * authenticator app use. Only for e2e and the one-off enrollment script:
 * the app itself never generates codes. No path aliases or TS-only syntax,
 * so plain `node` can run it (scripts/enroll-e2e-totp.mts).
 */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) throw new Error("Invalid base32 character in TOTP secret.");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function totp(secret: Buffer, timeMs: number, digits = 6): string {
  const counter = Math.floor(timeMs / 1000 / STEP_SECONDS);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", secret).update(message).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return String(binary).padStart(digits, "0");
}

/** Milliseconds left in the current 30 s window. */
export function msLeftInWindow(timeMs: number): number {
  return STEP_SECONDS * 1000 - (timeMs % (STEP_SECONDS * 1000));
}

/**
 * Current code for a base32 secret, waiting for the next window when this one
 * has under `minLeftMs` left — so the code can't expire between typing and the
 * server checking it.
 */
export async function freshTotp(secretBase32: string, minLeftMs = 3000): Promise<string> {
  const left = msLeftInWindow(Date.now());
  if (left < minLeftMs) await new Promise((resolve) => setTimeout(resolve, left + 50));
  return totp(base32Decode(secretBase32), Date.now());
}
