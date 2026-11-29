/**
 * When a background video may play (plan F7 §4, brief: reduced motion, data
 * saver, "Video na mobile", hidden tab). Shared by the built-in video and the
 * custom layer. Browser-only.
 */

/** Set by setVideoOnMobile; readable before sign-in, so the login page's video obeys it too. */
export const VIDEO_ON_MOBILE_COOKIE = "bg-video-mobile";
export const BACKGROUND_CACHE = "ld-backgrounds-v1";
const PHONE_QUERY = "(max-width: 639px)";

export function videoOnMobileFromCookie(): boolean {
  return !/(?:^|; )bg-video-mobile=0(?:;|$)/.test(document.cookie);
}

/** Still image only: reduced motion, data saver, or a phone with "Video na mobile" off. */
export function stillOnly(videoOnMobile: boolean): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    connection?.saveData === true ||
    (!videoOnMobile && window.matchMedia(PHONE_QUERY).matches)
  );
}
