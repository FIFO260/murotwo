import type { Rgb } from "@/lib/theme/glass-floor";

/**
 * What a stored background file really is, from its first bytes — never from the
 * name or the declared type. Checked on the server after upload (finalize).
 */
export type SniffedMedia = "image/jpeg" | "video/mp4" | "video/quicktime";

const ascii = (bytes: Uint8Array, from: number, length: number) =>
  String.fromCharCode(...bytes.subarray(from, from + length));

/** Atoms an older QuickTime file may start with when it has no `ftyp` box. */
const LEGACY_QUICKTIME_ATOMS = new Set(["moov", "mdat", "wide", "free", "skip", "pnot"]);

export function sniffMedia(bytes: Uint8Array): SniffedMedia | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length < 12) return null;
  const box = ascii(bytes, 4, 4);
  // ISO base media: [size][ftyp][major brand]. QuickTime's brand is "qt  "; anything else (isom, mp41, mp42,
  // avc1, M4V …) is MP4.
  if (box === "ftyp") return ascii(bytes, 8, 4) === "qt  " ? "video/quicktime" : "video/mp4";
  return LEGACY_QUICKTIME_ATOMS.has(box) ? "video/quicktime" : null;
}

/** The declared type must agree with the bytes: a video declared as MP4 may be either container. */
export function sniffMatchesDeclared(sniffed: SniffedMedia | null, declared: string): boolean {
  if (!sniffed) return false;
  if (declared === "image/jpeg") return sniffed === "image/jpeg";
  if (declared === "video/mp4" || declared === "video/quicktime") return sniffed !== "image/jpeg";
  return false;
}

/**
 * The brightest spot of a frame, from RGBA pixels the browser already scaled
 * down (a ~64 px wide canvas stands in for the glass blur: one pixel there is
 * roughly one blur radius on a desktop screen). Feeds minScrimPctFor.
 */
export function brightestSpot(pixels: Uint8ClampedArray): Rgb {
  let best: Rgb = { r: 0, g: 0, b: 0 };
  let bestScore = -1;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    // Rec. 709 weights on the raw channels are enough to rank pixels; the exact check runs in glass-floor.
    const score = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
    if (score > bestScore) {
      bestScore = score;
      best = { r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] };
    }
  }
  return best;
}

/** Fits width × height inside a square of `maxEdge`, never upscaling. */
export function fitWithin(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
