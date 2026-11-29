"use client";

import { useSyncExternalStore } from "react";

const PHONE_QUERY = "(max-width: 639px)";

let phoneQuery: MediaQueryList | null = null;
const getPhoneQuery = () => (phoneQuery ??= window.matchMedia(PHONE_QUERY));

function subscribe(onChange: () => void) {
  const query = getPhoneQuery();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Phone layout flag (below `sm:`) — false on the server and during hydration,
 * then follows the viewport. One shared media query, so many calendar items
 * can read it without a listener each re-rendering on its own.
 */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => getPhoneQuery().matches,
    () => false,
  );
}
