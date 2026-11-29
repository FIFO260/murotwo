import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy, buildSecurityHeaders, storageOrigin } from "@/lib/security/headers";

function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy.split("; ").map((directive) => {
      const [name, ...values] = directive.split(" ");
      return [name, values];
    }),
  );
}

describe("buildContentSecurityPolicy", () => {
  it("locks production to same-origin without eval", () => {
    const csp = directives(buildContentSecurityPolicy({ isDev: false }));
    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(csp.get("script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(csp.get("connect-src")).toEqual(["'self'"]);
    expect(csp.get("img-src")).toEqual(["'self'", "data:", "blob:"]);
    expect(csp.get("media-src")).toEqual(["'self'", "blob:"]);
    expect(csp.get("font-src")).toEqual(["'self'"]);
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("base-uri")).toEqual(["'none'"]);
    expect(csp.get("form-action")).toEqual(["'self'"]);
    expect(csp.has("upgrade-insecure-requests")).toBe(true);
  });

  it("allows eval and the HMR websocket only in dev, without upgrading to https", () => {
    const csp = directives(buildContentSecurityPolicy({ isDev: true }));
    expect(csp.get("script-src")).toContain("'unsafe-eval'");
    expect(csp.get("connect-src")).toEqual(["'self'", "ws:"]);
    expect(csp.has("upgrade-insecure-requests")).toBe(false);
  });

  it("adds the Supabase project origin (only it) for Storage uploads and downloads", () => {
    const origin = "https://abcdefgh.supabase.co";
    const csp = directives(buildContentSecurityPolicy({ isDev: false, supabaseOrigin: origin }));
    expect(csp.get("connect-src")).toEqual(["'self'", origin]);
    expect(csp.get("img-src")).toEqual(["'self'", "data:", "blob:", origin]);
    expect(csp.get("media-src")).toEqual(["'self'", "blob:", origin]);
    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(buildContentSecurityPolicy({ isDev: false, supabaseOrigin: origin })).not.toMatch(/\*/);
  });

  it("never uses a nonce or hash (they would disable 'unsafe-inline' under PPR)", () => {
    const policy = buildContentSecurityPolicy({ isDev: false });
    expect(policy).not.toMatch(/nonce-|sha256-|strict-dynamic/);
  });
});

describe("buildSecurityHeaders", () => {
  const byKey = (isDev: boolean) => new Map(buildSecurityHeaders({ isDev }).map((header) => [header.key, header.value]));

  it("sends the hardening headers and noindex", () => {
    const headers = byKey(false);
    expect(headers.get("Strict-Transport-Security")).toBe("max-age=63072000; includeSubDomains");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
    expect(headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(headers.get("Permissions-Policy")).toContain("camera=()");
    expect(headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
    expect(headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");
  });

  it("leaves HSTS out on localhost", () => {
    expect(byKey(true).has("Strict-Transport-Security")).toBe(false);
  });
});

describe("storageOrigin", () => {
  it("keeps only the origin of an https project URL", () => {
    expect(storageOrigin("https://abcdefgh.supabase.co/")).toBe("https://abcdefgh.supabase.co");
    expect(storageOrigin("https://abcdefgh.supabase.co/rest/v1")).toBe("https://abcdefgh.supabase.co");
  });

  it("refuses plain http (except a local Supabase) and garbage", () => {
    expect(storageOrigin("http://evil.example")).toBeNull();
    expect(storageOrigin("http://127.0.0.1:54321")).toBe("http://127.0.0.1:54321");
    expect(storageOrigin("not a url")).toBeNull();
    expect(storageOrigin(undefined)).toBeNull();
  });
});
