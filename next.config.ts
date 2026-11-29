import type { NextConfig } from "next";

import { buildSecurityHeaders, storageOrigin } from "./lib/security/headers";
import packageJson from "./package.json";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Shown in Nastavenia → O appke. Inlined at build time; VERCEL_GIT_COMMIT_SHA exists only in Vercel builds.
  env: {
    APP_VERSION: packageJson.version,
    APP_COMMIT: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev",
    APP_BUILD_TIME: new Date().toISOString(),
  },
  poweredByHeader: false,
  // CSP, HSTS, noindex & co. on every response, static files included (plan F5.5 §3).
  async headers() {
    const supabaseOrigin = storageOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const headers = buildSecurityHeaders({ isDev: process.env.NODE_ENV === "development", supabaseOrigin });
    return [
      { source: "/:path*", headers },
      // The built-in background (F7 block A): Vercel serves public/ with max-age=0, so the 3.2 MB video was fetched
      // again on every visit. The file names carry a version (…-v1.mp4) — a new video gets a new name — so a year
      // and immutable are safe. The custom background has its own Cache Storage (lib/background/playback.ts).
      {
        source: "/videos/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      // The service worker must never be served from a cache, or an update would never reach the phone.
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
  logging: {
    // Dev logs every Server Function call with its arguments — that would
    // print .ics URLs (access tokens) and Apple app-specific passwords into
    // the terminal (plan F5 §6: secrets never in logs).
    serverFunctions: false,
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
