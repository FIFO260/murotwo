import { ProviderError } from "@/lib/calendar/providers/types";

/**
 * Apple iCloud (CalDAV) pieces without network access — tested directly;
 * the provider itself is lib/calendar/providers/apple.ts.
 */

export type AppleCredentials = { appleId: string; appPassword: string };

/** App-specific passwords look like "abcd-efgh-ijkl-mnop"; spaces from copying are dropped. */
export function normalizeAppPassword(input: string): string | null {
  const compact = input.replace(/\s+/g, "").toLowerCase();
  const match = /^([a-z]{4})-?([a-z]{4})-?([a-z]{4})-?([a-z]{4})$/.exec(compact);
  return match ? match.slice(1).join("-") : null;
}

export function serializeAppleCredentials(credentials: AppleCredentials): string {
  return JSON.stringify({ appleId: credentials.appleId, appPassword: credentials.appPassword });
}

/** Decrypted credential text → credentials; anything malformed means the source must be reconnected. */
export function parseAppleCredentials(text: string): AppleCredentials {
  try {
    const value: unknown = JSON.parse(text);
    if (
      typeof value === "object" &&
      value !== null &&
      typeof (value as AppleCredentials).appleId === "string" &&
      typeof (value as AppleCredentials).appPassword === "string"
    ) {
      return { appleId: (value as AppleCredentials).appleId, appPassword: (value as AppleCredentials).appPassword };
    }
  } catch {
    // fall through
  }
  throw new ProviderError("auth");
}

/**
 * tsdav throws plain Errors whose message carries the HTTP status (and
 * sometimes the server's raw response) — classified here by status only;
 * the message itself never travels further.
 */
export function davErrorToProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderError) return error;
  // fetch() network failures and our own timeout.
  if (error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError")) {
    return new ProviderError("unavailable");
  }
  const message = error instanceof Error ? error.message : "";
  if (/Invalid credentials|\b40[13]\b/.test(message)) return new ProviderError("auth");
  if (/\b429\b/.test(message)) return new ProviderError("rate_limited");
  if (/\b5\d\d\b/.test(message)) return new ProviderError("unavailable");
  return new ProviderError("invalid_response");
}

/** CalDAV traffic may only go to Apple's servers over https (discovery follows server-sent URLs). */
export function isAppleCalDavUrl(url: URL): boolean {
  return url.protocol === "https:" && (url.hostname === "icloud.com" || url.hostname.endsWith(".icloud.com"));
}

const MAX_REDIRECTS = 3;

/**
 * Wraps fetch for tsdav: only https *.icloud.com (CalDAV discovery follows
 * URLs the server sends), with a timeout per request. Redirects are followed
 * here hop by hop so every Location is re-checked — plain fetch would follow
 * them anywhere. When tsdav asks for `redirect: "manual"` itself, each of its
 * hops comes back through the wrapper and is checked the same way.
 */
export function appleOnly(baseFetch: typeof fetch, timeoutMs: number): typeof fetch {
  return async (input, init) => {
    let url = new URL(input instanceof Request ? input.url : input.toString());
    let hopInit: RequestInit = { ...init, signal: init?.signal ?? AbortSignal.timeout(timeoutMs) };
    const followHere = (init?.redirect ?? "follow") === "follow";

    for (let redirects = 0; ; redirects++) {
      if (!isAppleCalDavUrl(url)) throw new ProviderError("invalid_response");
      const target = input instanceof Request && redirects === 0 ? input : url;
      const response = await baseFetch(target, followHere ? { ...hopInit, redirect: "manual" } : hopInit);
      const location = response.headers.get("location");
      if (!followHere || response.status < 300 || response.status >= 400 || !location) return response;
      if (redirects >= MAX_REDIRECTS) throw new ProviderError("invalid_response");

      url = new URL(location, url);
      const method = (hopInit.method ?? "GET").toUpperCase();
      // 303 — and 301/302 after a POST — continue as GET without a body (fetch spec).
      if (response.status === 303 || ((response.status === 301 || response.status === 302) && method === "POST")) {
        hopInit = { ...hopInit, method: "GET", body: undefined };
      }
    }
  };
}

/** Why connecting failed — for the form; never quotes the server. */
export function appleConnectError(error: unknown): string {
  const kind = davErrorToProviderError(error).kind;
  if (kind === "auth") {
    return "Apple ID alebo heslo pre aplikácie nesedí. Použi heslo pre aplikácie, nie heslo k Apple ID.";
  }
  if (kind === "unavailable" || kind === "rate_limited") return "iCloud teraz neodpovedá — skús to o chvíľu.";
  return "Pripojenie k iCloudu zlyhalo.";
}
