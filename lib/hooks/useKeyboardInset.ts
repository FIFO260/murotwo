"use client";

import { useSyncExternalStore } from "react";

import { keyboardInset } from "@/lib/hooks/keyboard-inset";

function subscribe(onChange: () => void) {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  viewport.addEventListener("resize", onChange);
  viewport.addEventListener("scroll", onChange);
  return () => {
    viewport.removeEventListener("resize", onChange);
    viewport.removeEventListener("scroll", onChange);
  };
}

function snapshot() {
  const viewport = window.visualViewport;
  return viewport ? keyboardInset(window.innerHeight, viewport.height, viewport.offsetTop) : 0;
}

/** px the on-screen keyboard covers (iOS); 0 on the server, on desktop and with no keyboard. */
export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribe, snapshot, () => 0);
}
