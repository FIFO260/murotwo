/**
 * Security headers for every response, set from next.config.ts `headers()`
 * (applies to static files too, which proxy.ts never sees). Plan F5.5 §3.
 *
 * CSP without nonces on purpose: nonces need every page rendered per request,
 * and Next documents nonce-based CSP as incompatible with Partial Prerendering
 * — this app's static shells (Cache Components) carry inline RSC scripts that
 * could never get one. A hash doesn't work either: listing one disables
 * 'unsafe-inline', which those inline scripts need. So scripts stay
 * 'self' + 'unsafe-inline'; everything else is locked to same-origin. A new
 * external origin (a CDN) must be added here explicitly.
 *
 * The one exception is Supabase Storage (F7 block V): the browser uploads a
 * background straight to a signed URL and fetches it once into Cache Storage,
 * so its origin — from NEXT_PUBLIC_SUPABASE_URL at build time, never a
 * wildcard — joins connect-src, img-src and media-src; media-src also takes
 * blob: (videos play from the cached copy).
 */

/** The bare origin of a Supabase project URL, or null when there is none (unit tests, missing env). */
export function storageOrigin(supabaseUrl: string | undefined): string | null {
  if (!supabaseUrl) return null;
  try {
    const url = new URL(supabaseUrl);
    return url.protocol === "https:" || url.hostname === "localhost" || url.hostname === "127.0.0.1"
      ? url.origin
      : null;
  } catch {
    return null;
  }
}

type Header = { key: string; value: string };

export function buildContentSecurityPolicy({
  isDev,
  supabaseOrigin = null,
}: {
  isDev: boolean;
  supabaseOrigin?: string | null;
}): string {
  const storage = supabaseOrigin ? [supabaseOrigin] : [];
  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    // React dev tooling rebuilds error stacks with eval — never in production.
    ["script-src", "'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])],
    // SSR'd style="" attributes (motion, inline layout values).
    ["style-src", "'self'", "'unsafe-inline'"],
    // data: — the TOTP QR code from Supabase is an SVG data URI.
    ["img-src", "'self'", "data:", "blob:", ...storage],
    ["media-src", "'self'", "blob:", ...storage],
    ["font-src", "'self'"],
    // Supabase only for Storage (signed upload/download URLs); data still goes through the server.
    // Dev needs the HMR websocket.
    ["connect-src", "'self'", ...storage, ...(isDev ? ["ws:"] : [])],
    ["worker-src", "'self'"],
    ["manifest-src", "'self'"],
    ["frame-src", "'none'"],
    ["object-src", "'none'"],
    ["base-uri", "'none'"],
    ["form-action", "'self'"],
    ["frame-ancestors", "'none'"],
  ];
  const policy = directives.map((directive) => directive.join(" "));
  // Would break plain-http localhost in dev.
  if (!isDev) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}

export function buildSecurityHeaders({
  isDev,
  supabaseOrigin = null,
}: {
  isDev: boolean;
  supabaseOrigin?: string | null;
}): Header[] {
  return [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy({ isDev, supabaseOrigin }) },
    // No preload until the final domain is known — preloading is hard to undo.
    ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "no-referrer" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  ];
}
