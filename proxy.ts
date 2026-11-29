import { NextResponse, type NextRequest } from "next/server";

import { proxyRedirect } from "@/lib/auth/proxy-routing";
import { createClient } from "@/lib/supabase/proxy-client";

/**
 * Optimistic first filter: refreshes the Supabase session and redirects by
 * the verified JWT's assurance level (see proxyRedirect). Never the only
 * check — the (app) AuthGate, every Server Action and RLS re-verify.
 *
 * getClaims() rather than getUser(): it refreshes an expired session the
 * same way and verifies the token's signature, without asking the Auth server
 * on every request. Revoked sessions are caught by the DAL's getUser().
 */
export async function proxy(request: NextRequest) {
  const { supabase, getResponse } = createClient(request);

  const { data, error } = await supabase.auth.getClaims();
  const claims = error ? null : data?.claims;
  const aal = !claims ? null : claims.aal === "aal2" ? "aal2" : "aal1";

  const target = proxyRedirect(request.nextUrl.pathname, aal);
  if (target) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    // A session refreshed by getClaims() must reach the browser on the redirect too.
    for (const cookie of getResponse().cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  return getResponse();
}

export const config = {
  matcher: [
    // robots.txt must stay public — otherwise crawlers get the login redirect instead of "disallow".
    // The PWA files too (F7 §7): the browser fetches the manifest, icons and service worker without a session,
    // and the offline page is exactly what's shown when there is none to reach.
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|videos/|icons/|manifest.webmanifest|sw.js|offline.html|apple-icon).*)",
  ],
};
