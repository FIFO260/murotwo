"use client";

import { useEffect } from "react";

/**
 * Registers public/sw.js (offline page only, plan F7 §7) in production builds. Not in dev: a worker between the
 * dev server and the browser only gets in the way of HMR, and there's nothing to test offline there.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // No worker (private mode, unsupported) just means no offline page — the app works the same.
    });
  }, []);

  return null;
}
