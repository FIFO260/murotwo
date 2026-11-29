import "server-only";

import { cache } from "react";
import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string | undefined;
};

/** aal1 = password only, aal2 = password + a verified second factor (TOTP). */
export type AssuranceLevel = "aal1" | "aal2";

export type SessionState = {
  user: CurrentUser;
  aal: AssuranceLevel;
  /** Has at least one verified TOTP factor — an aal1 session then still owes the code. */
  hasVerifiedFactor: boolean;
};

/**
 * The signed-in user and how strongly they're authenticated, or null.
 * Never redirects. Memoized per render pass via React's cache().
 *
 * `getUser()` asks the Auth server, so a session revoked elsewhere ("sign out
 * other sessions") is caught on the next request, not when the JWT expires.
 * `getClaims()` verifies the same access token's signature and gives the
 * `aal` claim; its `sub` must be the user getUser() returned.
 *
 * `await connection()` comes first on purpose: Supabase's `getUser()` calls
 * `Date.now()` internally (checking JWT expiry) before it ever reads
 * cookies — under Cache Components that unstable read must happen after a
 * recognized dynamic API, or the prerenderer errors instead of excluding
 * this scope from the static shell. `cookies()` inside `createClient()`
 * alone isn't early enough to cover it.
 */
export const getSessionState = cache(async (): Promise<SessionState | null> => {
  await connection();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: claimsData, error } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (error || !claims || claims.sub !== user.id) return null;

  return {
    user: { id: user.id, email: user.email },
    aal: claims.aal === "aal2" ? "aal2" : "aal1",
    hasVerifiedFactor: (user.factors ?? []).some((factor) => factor.status === "verified"),
  };
});

/**
 * Whether a session may use the app: password and a TOTP code (aal2). A user
 * without a factor isn't let in on the password alone — they set one up
 * first (/prihlasenie/nastavenie). Matches the require_aal2 RLS policies.
 */
export function isFullyAuthenticated(state: SessionState): boolean {
  return state.aal === "aal2";
}

/**
 * Who is signed in, or null — what every Server Action and the (app)
 * layout's AuthGate check. A session that still owes its second factor
 * doesn't count (see isFullyAuthenticated).
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const state = await getSessionState();
  return state && isFullyAuthenticated(state) ? state.user : null;
});

/**
 * Like getCurrentUser, but a password-only (aal1) session counts too. Only
 * for the MFA screens and actions (/prihlasenie/overenie, /prihlasenie/
 * nastavenie) — never for anything that touches app data.
 */
export const getPartialSession = getSessionState;
