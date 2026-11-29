"use client";

import { useEffect, useRef } from "react";

import { stillOnly, videoOnMobileFromCookie } from "@/lib/background/playback";

const CUSTOM_ATTRIBUTE = "data-custom-background";

/**
 * The built-in video (root layout — also behind the login page). It plays only
 * when it may: not under a custom background (CustomBackgroundLayer marks
 * <html>), not with reduced motion, data saver or "Video na mobile" off on a
 * phone, and never in a hidden tab. Otherwise the poster stays.
 */
export function BuiltInBackground() {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const root = document.documentElement;

    const update = () => {
      const may = !document.hidden && !root.hasAttribute(CUSTOM_ATTRIBUTE) && !stillOnly(videoOnMobileFromCookie());
      if (may) {
        // Muted, so autoplay policy allows it; a refusal just leaves the poster.
        element.play().catch(() => {});
      } else {
        element.pause();
      }
    };

    update();
    document.addEventListener("visibilitychange", update);
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: [CUSTOM_ATTRIBUTE] });
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener("change", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      observer.disconnect();
      motion.removeEventListener("change", update);
    };
  }, []);

  return (
    <video
      ref={video}
      className="h-full w-full object-cover"
      muted
      loop
      playsInline
      poster="/videos/ink-violet-poster-v1.jpg"
      preload="metadata"
    >
      <source src="/videos/ink-violet-720-v1.mp4" type="video/mp4" />
    </video>
  );
}
