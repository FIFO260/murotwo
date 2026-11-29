import { storedExtension, type BackgroundMimeType } from "@/lib/settings/background-files";

/**
 * Object names in the `backgrounds` bucket, all under the owner's folder
 * (the Storage policies and backgrounds_storage_path_check require it):
 *   <user>/<id>.jpg|.mp4|.mov   the background itself
 *   <user>/<id>-poster.jpg      video only: frame shown before/instead of playback
 *   <user>/<id>-thumb.jpg       every background: ~480 px for the gallery, so tiles never pull full files
 */
export function backgroundPaths(userId: string, id: string, kind: "image" | "video", mimeType: BackgroundMimeType) {
  return {
    file: `${userId}/${id}.${storedExtension(kind, mimeType)}`,
    poster: kind === "video" ? `${userId}/${id}-poster.jpg` : null,
    thumb: `${userId}/${id}-thumb.jpg`,
  };
}

export function thumbPath(userId: string, id: string): string {
  return `${userId}/${id}-thumb.jpg`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

/** The background id an object name belongs to ("<id>.mov", "<id>-thumb.jpg" → "<id>"), or null. */
export function backgroundIdOf(objectName: string): string | null {
  return UUID.exec(objectName)?.[0] ?? null;
}

/** Objects without a background row, older than the 2 h upload token — leftovers of an upload that never finished. */
export function orphanedObjects(
  objects: { name: string; created_at: string | null }[],
  knownIds: Set<string>,
  now: Date,
): string[] {
  const cutoff = now.getTime() - 3 * 60 * 60 * 1000;
  return objects
    .filter((object) => {
      const id = backgroundIdOf(object.name);
      const created = object.created_at ? Date.parse(object.created_at) : Number.NaN;
      return id !== null && !knownIds.has(id) && Number.isFinite(created) && created < cutoff;
    })
    .map((object) => object.name);
}
