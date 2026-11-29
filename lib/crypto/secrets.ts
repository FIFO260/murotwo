import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Encryption of integration secrets at rest (OAuth refresh tokens, app-specific
 * passwords, .ics URLs) — plan F5 §6. AES-256-GCM with a 12-byte random IV and
 * a 16-byte tag; the additional authenticated data binds a ciphertext to its
 * row (`${userId}:${sourceId}`), so it can't be copied to another source or
 * user and still decrypt. Stored as `v1:<iv>:<tag>:<ciphertext>` (base64) —
 * the version prefix leaves room for a future key rotation.
 *
 * The key (`ENCRYPTION_KEY`, 32 bytes base64) lives only in the server env.
 * Errors never include the plaintext, the ciphertext or the key.
 *
 * Rotation (plan F5.5 §10): the new key goes to `ENCRYPTION_KEY`, the old one
 * to `ENCRYPTION_KEY_PREVIOUS`. Decryption tries both (the GCM tag tells which
 * one fits), encryption always uses the current key, and `rewrapSecret` lets
 * a sync re-encrypt what still needs the previous one. Once everything is
 * re-encrypted, `ENCRYPTION_KEY_PREVIOUS` is removed.
 */

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BASE64 = /^[A-Za-z0-9+/]{43}=$/;

export type SecretContext = { userId: string; sourceId: string };

function loadKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY?.trim();
  if (!raw) throw new Error("ENCRYPTION_KEY is not set — generate one with `openssl rand -base64 32`.");
  if (!KEY_BASE64.test(raw)) throw new Error("ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
  return Buffer.from(raw, "base64");
}

/** The key being rotated out, or null when no rotation is in progress. */
function loadPreviousKey(): Buffer | null {
  const raw = process.env.ENCRYPTION_KEY_PREVIOUS?.trim();
  if (!raw) return null;
  if (!KEY_BASE64.test(raw)) throw new Error("ENCRYPTION_KEY_PREVIOUS must be 32 bytes, base64-encoded.");
  return Buffer.from(raw, "base64");
}

function aad({ userId, sourceId }: SecretContext): Buffer {
  return Buffer.from(`${userId}:${sourceId}`, "utf8");
}

export function encryptSecret(plaintext: string, context: SecretContext): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, loadKey(), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(aad(context));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64"), tag.toString("base64"), ciphertext.toString("base64")].join(":");
}

function decryptWith(key: Buffer, iv: Buffer, tag: Buffer, ciphertext: Buffer, context: SecretContext): string | null {
  const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  decipher.setAAD(aad(context));
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    // GCM auth failure: wrong key, tampered data, or a ciphertext moved to another row.
    return null;
  }
}

/** Plaintext plus which key opened it. */
function open(payload: string, context: SecretContext): { plaintext: string; usedPreviousKey: boolean } {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) throw new Error("Unsupported secret format.");
  const [, ivB64, tagB64, ciphertextB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new Error("Unsupported secret format.");
  const ciphertext = Buffer.from(ciphertextB64, "base64");

  const current = decryptWith(loadKey(), iv, tag, ciphertext, context);
  if (current !== null) return { plaintext: current, usedPreviousKey: false };
  const previousKey = loadPreviousKey();
  const previous = previousKey && decryptWith(previousKey, iv, tag, ciphertext, context);
  if (previous != null) return { plaintext: previous, usedPreviousKey: true };
  throw new Error("Secret could not be decrypted.");
}

export function decryptSecret(payload: string, context: SecretContext): string {
  return open(payload, context).plaintext;
}

/**
 * The same secret re-encrypted with the current key when it still needed
 * the previous one, otherwise null (nothing to do). Throws like decryptSecret.
 */
export function rewrapSecret(payload: string, context: SecretContext): string | null {
  const { plaintext, usedPreviousKey } = open(payload, context);
  return usedPreviousKey ? encryptSecret(plaintext, context) : null;
}
