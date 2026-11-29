/**
 * What a custom background file may be — one list for the Storage bucket
 * (M9 allowed_mime_types, a test keeps them equal), the upload action and the
 * client check. iPhone reality (checked 28. 11. 2026, to confirm on the device
 * in block I): videos arrive as the camera roll's original, usually HEVC in
 * QuickTime (.mov); photos as JPEG (iOS converts HEIC when `accept` lists
 * types), screenshots as PNG.
 *
 * Photos are still re-encoded to JPEG in the browser before upload (≤ 3840 px,
 * ≤ 10 MB, EXIF and GPS dropped), so the bucket accepting PNG/WebP is headroom,
 * not what the app stores. Videos are stored as they come.
 */
export const BACKGROUND_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/quicktime",
] as const;

export type BackgroundMimeType = (typeof BACKGROUND_MIME_TYPES)[number];

/** Same as the bucket's file_size_limit; photos additionally ≤ 10 MB after re-encoding (backgrounds_size_check). */
export const MAX_BACKGROUND_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_BACKGROUND_PHOTO_BYTES = 10 * 1024 * 1024;

/**
 * The file picker also offers HEIC: Safari decodes it and the re-encode turns
 * it into JPEG, so it never reaches the bucket as HEIC.
 */
export const BACKGROUND_INPUT_ACCEPT = [...BACKGROUND_MIME_TYPES, "image/heic", "image/heif", ".heic", ".heif"].join(
  ",",
);

export function isBackgroundMimeType(value: string): value is BackgroundMimeType {
  return (BACKGROUND_MIME_TYPES as readonly string[]).includes(value);
}

/** The stored file's extension — must match backgrounds_storage_path_check (M9). */
export function storedExtension(kind: "image" | "video", mimeType: BackgroundMimeType): "jpg" | "mp4" | "mov" {
  if (kind === "image") return "jpg";
  return mimeType === "video/quicktime" ? "mov" : "mp4";
}
