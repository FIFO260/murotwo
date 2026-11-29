import { ProviderError } from "@/lib/calendar/providers/types";

/**
 * `.ics` subscription URLs are secrets (plan F5 P4): they usually carry an
 * access token, so they're stored encrypted and the UI only ever sees the
 * masked label from `maskIcsUrl`.
 */

/** Pasted text → https URL (`webcal://`/`webcals://` become https), or null if it isn't one. */
export function normalizeIcsUrl(input: string): URL | null {
  const trimmed = input.trim().replace(/^webcals?:\/\//i, "https://");
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:" || !url.hostname) return null;
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

/**
 * "p52-caldav.icloud.com/…a1b2" — the host and the last 4 characters
 * (before a ".ics" suffix), enough to tell two subscriptions apart without
 * revealing the token.
 */
export function maskIcsUrl(url: URL): string {
  // A trailing ".ics" says nothing about which subscription it is.
  const rest = `${url.pathname}${url.search}`.replace(/\/+$/, "").replace(/\.ics$/i, "");
  return rest.length > 1 ? `${url.hostname}/…${rest.slice(-4)}` : url.hostname;
}

/** Why a new subscription couldn't be added — shown in the form, never with the URL or the server's text. */
export function icsConnectError(error: unknown): string {
  if (error instanceof ProviderError) {
    switch (error.kind) {
      case "gone":
      case "auth":
        return "Odkaz nefunguje — server ho odmietol. Skontroluj, či je skopírovaný celý.";
      case "invalid_response":
        return "Na odkaze nie je kalendár vo formáte .ics.";
      case "unavailable":
      case "rate_limited":
        return "Server s kalendárom teraz neodpovedá — skús to o chvíľu.";
    }
  }
  return "Odber sa nepodarilo pridať.";
}
