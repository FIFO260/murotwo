import "server-only";

import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import { isIP, type LookupFunction } from "node:net";

import { isPublicAddress } from "@/lib/net/public-address";

/** The URL points (or redirects) somewhere a server must not fetch, or isn't https. */
export class BlockedUrlError extends Error {
  constructor() {
    super("Blocked URL");
    this.name = "BlockedUrlError";
  }
}

/** The body exceeded `maxBytes`. */
export class ResponseTooLargeError extends Error {
  constructor() {
    super("Response too large");
    this.name = "ResponseTooLargeError";
  }
}

/**
 * DNS lookup that refuses non-public addresses. It runs inside the socket
 * connect, so the address checked is the address used — a DNS answer that
 * changes between a check and the request (rebinding) can't slip through.
 */
const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, "", 4);
    if (addresses.length === 0 || !addresses.every((entry) => isPublicAddress(entry.address))) {
      return callback(new BlockedUrlError(), "", 4);
    }
    if (options.all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function assertFetchable(url: URL) {
  if (url.protocol !== "https:") throw new BlockedUrlError();
  // IP literals skip DNS (and so the lookup above) — check them here.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host)) throw new BlockedUrlError();
}

/**
 * GET of a user-supplied https URL from the server, guarded against SSRF:
 * https only, every resolved address public, at most 3 redirects (each
 * re-checked), a timeout and a body size cap. Non-2xx statuses are returned,
 * not thrown, so callers can map them. Never logs the URL — it may carry a
 * secret token.
 */
export async function fetchPublicText(
  input: URL,
  options: { maxBytes: number; timeoutMs: number; accept?: string },
): Promise<{ status: number; text: string }> {
  let url = input;
  for (let redirects = 0; ; redirects++) {
    assertFetchable(url);
    const response = await getOnce(url, options);
    if (response.location && response.status >= 300 && response.status < 400) {
      if (redirects >= 3) throw new BlockedUrlError();
      url = new URL(response.location, url);
      continue;
    }
    return { status: response.status, text: response.text };
  }
}

function getOnce(
  url: URL,
  options: { maxBytes: number; timeoutMs: number; accept?: string },
): Promise<{ status: number; location: string | null; text: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "GET",
        lookup: publicOnlyLookup,
        timeout: options.timeoutMs,
        headers: { accept: options.accept ?? "*/*", "user-agent": "LifeDashboard/1.0 (calendar sync)" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const location = typeof res.headers.location === "string" ? res.headers.location : null;
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location, text: "" });
        }
        const declared = Number(res.headers["content-length"]);
        if (declared > options.maxBytes) {
          res.destroy();
          return reject(new ResponseTooLargeError());
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > options.maxBytes) {
            res.destroy();
            reject(new ResponseTooLargeError());
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status, location: null, text: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("Request timed out")));
    req.on("error", reject);
    req.end();
  });
}
