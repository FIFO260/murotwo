import type { AssuranceLevel } from "@/lib/auth/dal";

export const SIGN_IN_ROUTE = "/prihlasenie";
export const VERIFY_ROUTE = "/prihlasenie/overenie";
export const SETUP_ROUTE = "/prihlasenie/nastavenie";

/** Where a password-only (aal1) session may go: the code step, or setting up the first factor. */
const SECOND_STEP_ROUTES = [VERIFY_ROUTE, SETUP_ROUTE];

/**
 * proxy.ts's decision from the verified JWT alone — where to send a request,
 * or null to let it through. Optimistic: it can't tell whether an aal1 user
 * has a factor (the verify page sends them on to setup if not), and the
 * (app) AuthGate, every Server Action and RLS check again on their own.
 *
 * aal2 stays allowed on the setup route: its second step (the backup factor)
 * runs after the first code already made the session aal2.
 */
export function proxyRedirect(pathname: string, aal: AssuranceLevel | null): string | null {
  if (aal === null) return pathname === SIGN_IN_ROUTE ? null : SIGN_IN_ROUTE;
  if (aal === "aal1") return SECOND_STEP_ROUTES.includes(pathname) ? null : VERIFY_ROUTE;
  return pathname === SIGN_IN_ROUTE || pathname === VERIFY_ROUTE ? "/" : null;
}
