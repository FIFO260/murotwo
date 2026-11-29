/**
 * One-off: gives the dedicated e2e test user a TOTP factor and stores its
 * secret as E2E_TOTP_SECRET in .env.local (plan F5.5 §4). Run from kod/:
 *
 *   node scripts/enroll-e2e-totp.mts
 *
 * Never prints the secret or any API response body — output is one status
 * line. Refuses to run against the owner's account or the production project
 * (same guards as e2e/global.setup.ts) and does nothing if the user already
 * has a verified factor, so it can't overwrite a working secret.
 */
import { chmodSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";

import { assertNotProdSupabase } from "../e2e/prod-guard.ts";
import { freshTotp } from "../e2e/totp.ts";

const ENV_FILE = ".env.local";

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

/** Replaces or appends E2E_TOTP_SECRET= atomically, keeping the file's permissions. */
function writeSecret(secret: string) {
  const original = readFileSync(ENV_FILE, "utf8");
  const line = `E2E_TOTP_SECRET=${secret}`;
  const updated = /^E2E_TOTP_SECRET=.*$/m.test(original)
    ? original.replace(/^E2E_TOTP_SECRET=.*$/m, line)
    : `${original.replace(/\n?$/, "\n")}${line}\n`;
  const temporary = `${ENV_FILE}.tmp-${process.pid}`;
  writeFileSync(temporary, updated, { mode: 0o600 });
  chmodSync(temporary, statSync(ENV_FILE).mode & 0o777);
  renameSync(temporary, ENV_FILE);
}

try {
  process.loadEnvFile(ENV_FILE);
} catch {
  fail(`${ENV_FILE} not found — run from kod/.`);
}

const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, E2E_EMAIL, E2E_PASSWORD, OWNER_EMAIL } =
  process.env;
if (!NEXT_PUBLIC_SUPABASE_URL || !NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) fail("Supabase URL/key missing in .env.local.");
if (!E2E_EMAIL || !E2E_PASSWORD || !OWNER_EMAIL) fail("E2E_EMAIL, E2E_PASSWORD and OWNER_EMAIL must be set.");
if (E2E_EMAIL === OWNER_EMAIL) fail("E2E_EMAIL matches OWNER_EMAIL — refusing to touch the real account.");
try {
  assertNotProdSupabase(NEXT_PUBLIC_SUPABASE_URL);
} catch (error) {
  fail((error as Error).message);
}

const supabase = createClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { error: signInError } = await supabase.auth.signInWithPassword({ email: E2E_EMAIL, password: E2E_PASSWORD });
if (signInError) fail(`Sign-in failed (${signInError.code ?? signInError.status}).`);

const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
if (listError || !factors) fail(`Listing factors failed (${listError?.code ?? "no data"}).`);
if (factors.totp.length > 0) {
  await supabase.auth.signOut({ scope: "local" });
  console.log("E2E user already has a verified TOTP factor — nothing changed.");
  process.exit(0);
}
for (const factor of factors.all) {
  if (factor.factor_type === "totp" && factor.status === "unverified") {
    await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
}

const { data: enrollment, error: enrollError } = await supabase.auth.mfa.enroll({
  factorType: "totp",
  friendlyName: "e2e",
  issuer: "Life Dashboard",
});
if (enrollError || !enrollment) fail(`Enrollment failed (${enrollError?.code ?? "no data"}).`);

const secret = enrollment.totp.secret;
const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
  factorId: enrollment.id,
  code: await freshTotp(secret),
});
if (verifyError) {
  await supabase.auth.mfa.unenroll({ factorId: enrollment.id });
  fail(`Verification failed (${verifyError.code ?? verifyError.status}) — factor removed, nothing written.`);
}

writeSecret(secret);
await supabase.auth.signOut({ scope: "local" });
console.log("E2E TOTP enrolled; E2E_TOTP_SECRET written to .env.local.");
