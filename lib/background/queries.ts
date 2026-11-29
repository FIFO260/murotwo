import "server-only";

import { getCurrentUser } from "@/lib/auth/dal";
import { thumbPath } from "@/lib/background/paths";
import { createClient } from "@/lib/supabase/server";

const BUCKET = "backgrounds";
/** Long enough for a day with the app open; the file itself is cached on the device (Cache Storage) after one fetch. */
const DISPLAY_URL_SECONDS = 24 * 60 * 60;

export type ActiveBackground = {
  id: string;
  kind: "image" | "video";
  /** Signed URLs on the project's Storage host. */
  url: string;
  posterUrl: string | null;
  scrimPct: number;
};

/** The chosen custom background (user_settings.background_id) for Shell; null = built-in video or anything missing. */
export async function getActiveBackground(backgroundId: string | null): Promise<ActiveBackground | null> {
  if (!backgroundId) return null;

  const supabase = await createClient();
  const { data: row } = await supabase
    .from("backgrounds")
    .select("id, kind, storage_path, poster_path, scrim_pct")
    .eq("id", backgroundId)
    .maybeSingle();
  if (!row) return null;

  const paths = [row.storage_path, ...(row.poster_path ? [row.poster_path] : [])];
  const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(paths, DISPLAY_URL_SECONDS);
  const url = signed?.[0]?.signedUrl;
  if (!url) return null;

  return {
    id: row.id,
    kind: row.kind === "video" ? "video" : "image",
    url,
    posterUrl: row.poster_path ? (signed?.[1]?.signedUrl ?? null) : null,
    scrimPct: row.scrim_pct,
  };
}

/** Signed gallery thumbnails (~40 kB each), by background id. */
export async function getBackgroundThumbnails(ids: string[]): Promise<Record<string, string>> {
  const user = await getCurrentUser();
  if (!user || ids.length === 0) return {};
  const supabase = await createClient();
  const { data } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(
      ids.map((id) => thumbPath(user.id, id)),
      60 * 60,
    );
  const thumbs: Record<string, string> = {};
  data?.forEach((entry, index) => {
    if (entry.signedUrl) thumbs[ids[index]] = entry.signedUrl;
  });
  return thumbs;
}
