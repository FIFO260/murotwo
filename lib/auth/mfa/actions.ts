"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getPartialSession, type SessionState } from "@/lib/auth/dal";
import { enrollErrorMessage, totpErrorMessage } from "@/lib/auth/mfa/errors";
import { getVerifiedTotpFactors } from "@/lib/auth/mfa/queries";
import {
  factorIdSchema,
  signInCodeSchema,
  startTotpEnrollmentSchema,
  totpIssuer,
  verifyTotpSchema,
  type FactorIdInput,
  type SignInCodeInput,
  type StartTotpEnrollmentInput,
  type VerifyTotpInput,
} from "@/lib/auth/mfa/schemas";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { error: string | null };

export type TotpEnrollment = {
  factorId: string;
  /** SVG data URI from Supabase. */
  qrCode: string;
  /** Base32 setup key for manual entry (Apple Passwords). Shown once, never stored or logged. */
  secret: string;
  /** otpauth:// link — adds the factor in an authenticator on the same device. Same secrecy as `secret`. */
  uri: string;
};

const NOT_SIGNED_IN = "Nie si prihlásený.";

function revalidateSecurityPaths() {
  revalidatePath("/zabezpecenie");
}

/**
 * Adding a factor: the very first one with just the password (there's
 * nothing else to prove yet), every further one only from an aal2 session —
 * Supabase enforces the same, this just answers early and clearly.
 */
function mayEnroll(session: SessionState): boolean {
  return session.aal === "aal2" || !session.hasVerifiedFactor;
}

/**
 * Starts a TOTP enrollment and returns the QR code and setup key — the only
 * time the secret leaves the server. Abandoned unverified factors are removed
 * first so they don't pile up (each failed or closed attempt leaves one).
 */
export async function startTotpEnrollment(
  input: StartTotpEnrollmentInput,
): Promise<ActionResult & { enrollment: TotpEnrollment | null }> {
  const session = await getPartialSession();
  if (!session) return { error: NOT_SIGNED_IN, enrollment: null };
  if (!mayEnroll(session)) return { error: enrollErrorMessage({ code: "insufficient_aal" }), enrollment: null };

  const parsed = startTotpEnrollmentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje.", enrollment: null };

  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const factor of factors?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: parsed.data.friendlyName,
    issuer: totpIssuer(parsed.data.friendlyName),
  });
  if (error || !data) return { error: enrollErrorMessage(error), enrollment: null };

  return {
    error: null,
    enrollment: { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri },
  };
}

/** Confirms a new factor with its first code — the session becomes aal2. */
export async function confirmTotpEnrollment(input: VerifyTotpInput): Promise<ActionResult> {
  const session = await getPartialSession();
  if (!session) return { error: NOT_SIGNED_IN };
  if (!mayEnroll(session)) return { error: enrollErrorMessage({ code: "insufficient_aal" }) };

  const parsed = verifyTotpSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify(parsed.data);
  if (error) return { error: totpErrorMessage(error) };

  revalidateSecurityPaths();
  return { error: null };
}

/**
 * The second step of signing in: a code from any of the user's verified
 * factors. The user doesn't pick which one — the code is tried against each
 * in turn (a wrong code costs one attempt per factor); a rate limit stops at
 * once instead of burning the remaining factors' attempts too.
 */
export async function verifySignInCode(input: SignInCodeInput): Promise<ActionResult> {
  const session = await getPartialSession();
  if (!session) return { error: NOT_SIGNED_IN };

  const parsed = signInCodeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const factors = await getVerifiedTotpFactors();
  const supabase = await createClient();
  let lastError: { code?: string; status?: number } | null = null;
  let verified = false;
  for (const factor of factors) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: parsed.data.code });
    if (!error) {
      verified = true;
      break;
    }
    lastError = error;
    if (error.status === 429) break;
  }
  if (!verified) return { error: totpErrorMessage(lastError) };

  redirect("/");
}

/** Removes a factor — aal2 only, and never the last one (the account would drop back to password-only). */
export async function removeTotpFactor(input: FactorIdInput): Promise<ActionResult> {
  const session = await getPartialSession();
  if (!session) return { error: NOT_SIGNED_IN };
  if (session.aal !== "aal2") return { error: "Najprv sa over kódom." };

  const parsed = factorIdSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje." };

  const factors = await getVerifiedTotpFactors();
  if (!factors.some((factor) => factor.id === parsed.data.factorId)) return { error: "Faktor sa nenašiel." };
  if (factors.length <= 1) return { error: "Posledný faktor sa odstrániť nedá — najprv pridaj iný." };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId: parsed.data.factorId });
  if (error) return { error: "Faktor sa nepodarilo odstrániť." };

  revalidateSecurityPaths();
  return { error: null };
}

/** Signs out every other browser and device; this one stays signed in. */
export async function signOutOtherSessions(): Promise<ActionResult> {
  const session = await getPartialSession();
  if (!session) return { error: NOT_SIGNED_IN };
  if (session.aal !== "aal2") return { error: "Najprv si nastav overovanie kódom." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) return { error: "Ostatné relácie sa nepodarilo odhlásiť." };

  return { error: null };
}
