"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { BACKGROUND_CACHE, stillOnly } from "@/lib/background/playback";
import type { ActiveBackground } from "@/lib/background/queries";

/**
 * The chosen custom background on every page (Shell). The file is fetched once
 * per device through its signed URL and kept in Cache Storage under the
 * background's id — not the URL, whose token changes — so reloads and other
 * tabs cost no egress (Supabase Free: 5 GB/month). Not financial data, so the
 * "no offline copy of data" rule doesn't apply; logging out clears it.
 */

const cacheKey = (id: string, part: "file" | "poster") => `/__background/${id}/${part}`;

async function cachedObjectUrl(id: string, part: "file" | "poster", signedUrl: string, signal: AbortSignal) {
  let response: Response | undefined;
  let cache: Cache | null = null;
  try {
    cache = await caches.open(BACKGROUND_CACHE);
    response = await cache.match(cacheKey(id, part));
  } catch {
    // No Cache Storage (private mode, insecure context): fall back to plain fetches.
  }
  if (!response) {
    response = await fetch(signedUrl, { signal });
    if (!response.ok) throw new Error(`background ${response.status}`);
    if (cache) await cache.put(cacheKey(id, part), response.clone()).catch(() => {});
  }
  return URL.createObjectURL(await response.blob());
}

/** Keep only the active background's entries — a deleted or replaced one shouldn't linger on the device. */
async function pruneCache(activeId: string | null) {
  try {
    const cache = await caches.open(BACKGROUND_CACHE);
    for (const request of await cache.keys()) {
      if (!activeId || !new URL(request.url).pathname.startsWith(`/__background/${activeId}/`)) {
        await cache.delete(request);
      }
    }
  } catch {
    // Nothing cached, nothing to prune.
  }
}

export function CustomBackgroundLayer({
  background,
  videoOnMobile,
}: {
  background: ActiveBackground | null;
  videoOnMobile: boolean;
}) {
  const [source, setSource] = useState<{ id: string; url: string; kind: "image" | "video" } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- portal target exists only after mount
    setMounted(true);
  }, []);

  // Mark <html> (the built-in video pauses) and set this background's own scrim.
  useEffect(() => {
    if (!background) return;
    const root = document.documentElement;
    root.setAttribute("data-custom-background", "");
    root.style.setProperty("--scrim-opacity", String(background.scrimPct / 100));
    return () => {
      root.removeAttribute("data-custom-background");
      root.style.removeProperty("--scrim-opacity");
    };
  }, [background]);

  useEffect(() => {
    void pruneCache(background?.id ?? null);
    if (!background) return;
    const controller = new AbortController();
    // A video that mustn't play shows its poster — and the video itself is never downloaded.
    const still = background.kind === "video" && stillOnly(videoOnMobile);
    const part = still ? "poster" : "file";
    const url = still ? background.posterUrl : background.url;
    if (!url) return;
    let objectUrl: string | null = null;
    cachedObjectUrl(background.id, part, url, controller.signal)
      .then((created) => {
        objectUrl = created;
        setSource({ id: background.id, url: created, kind: still ? "image" : background.kind });
      })
      .catch(() => setSource(null));
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [background, videoOnMobile]);

  // Pause in a hidden tab (battery, CPU), resume when it's back.
  useEffect(() => {
    if (source?.kind !== "video") return;
    const onVisibility = () => {
      const video = document.querySelector<HTMLVideoElement>("[data-custom-background-video]");
      if (!video) return;
      if (document.hidden) video.pause();
      else video.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [source]);

  if (!mounted || !background || !source || source.id !== background.id) return null;

  return createPortal(
    <div aria-hidden data-background className="pointer-events-none fixed inset-0 -z-[15] overflow-hidden bg-black">
      {source.kind === "video" ? (
        <video
          data-custom-background-video
          key={source.url}
          className="h-full w-full object-cover"
          src={source.url}
          autoPlay
          muted
          loop
          playsInline
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- blob: URL from Cache Storage
        <img className="h-full w-full object-cover" src={source.url} alt="" />
      )}
    </div>,
    document.body,
  );
}
