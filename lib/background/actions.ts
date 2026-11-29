"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/dal";
import { sniffMatchesDeclared, sniffMedia } from "@/lib/background/media";
import { backgroundPaths, orphanedObjects } from "@/lib/background/paths";
import { storageOrigin } from "@/lib/security/headers";
import {
  BACKGROUND_MIME_TYPES,
  MAX_BACKGROUND_FILE_BYTES,
  MAX_BACKGROUND_PHOTO_BYTES,
  type BackgroundMimeType,
} from "@/lib/settings/background-files";
import { createClient } from "@/lib/supabase/server";
import { SCRIM_PCT_MAX, SCRIM_PCT_MIN } from "@/lib/theme/glass-floor";

const BUCKET = "backgrounds";
const MAX_BACKGROUNDS = 5;
/** Posters and thumbnails are small JPEGs made in the browser. */
const MAX_PREVIEW_BYTES = 2 * 1024 * 1024;
const DEFAULT_SCRIM_PCT = 45;
const NOT_SIGNED_IN = "Nie si prihlásený.";

type ActionResult = { error: string | null };

const kindAndType = z
  .object({ kind: z.enum(["image", "video"]), mimeType: z.enum(BACKGROUND_MIME_TYPES) })
  // Photos are always re-encoded to JPEG in the browser; videos keep their container.
  .refine(({ kind, mimeType }) =>
    kind === "image" ? mimeType === "image/jpeg" : mimeType === "video/mp4" || mimeType === "video/quicktime",
  );

const requestSchema = kindAndType.and(z.object({ sizeBytes: z.number().int().positive() }));

export type UploadTarget = { path: string; signedUrl: string };

export async function requestBackgroundUpload(input: z.input<typeof requestSchema>): Promise<
  | { error: string; id: null; targets: null }
  | { error: null; id: string; targets: { file: UploadTarget; poster: UploadTarget | null; thumb: UploadTarget } }
> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN, id: null, targets: null };
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return { error: "Tento súbor nevieme použiť.", id: null, targets: null };
  const { kind, mimeType, sizeBytes } = parsed.data;
  const limit = kind === "image" ? MAX_BACKGROUND_PHOTO_BYTES : MAX_BACKGROUND_FILE_BYTES;
  if (sizeBytes > limit) {
    const error = kind === "image" ? "Fotka má po úprave viac ako 10 MB." : "Video má viac ako 25 MB.";
    return { error, id: null, targets: null };
  }

  const supabase = await createClient();
  const { data: rows, error: rowsError } = await supabase.from("backgrounds").select("id");
  if (rowsError) return { error: "Nahrávanie sa nepodarilo pripraviť.", id: null, targets: null };
  if (rows.length >= MAX_BACKGROUNDS) {
    return { error: "Máš 5 pozadí — najprv jedno zmaž.", id: null, targets: null };
  }

  // Leftovers of uploads that never finished (tab closed mid-way) go first — they'd only use up the 1 GB.
  const storage = supabase.storage.from(BUCKET);
  const { data: objects } = await storage.list(user.id, { limit: 100 });
  const orphans = orphanedObjects(objects ?? [], new Set(rows.map((row) => row.id)), new Date());
  if (orphans.length) await storage.remove(orphans.map((name) => `${user.id}/${name}`));

  const id = crypto.randomUUID();
  const paths = backgroundPaths(user.id, id, kind, mimeType);
  const sign = async (path: string) => {
    const { data, error } = await storage.createSignedUploadUrl(path);
    return error ? null : { path, signedUrl: data.signedUrl };
  };
  const [file, poster, thumb] = await Promise.all([
    sign(paths.file),
    paths.poster ? sign(paths.poster) : Promise.resolve(null),
    sign(paths.thumb),
  ]);
  if (!file || !thumb || (paths.poster && !poster)) {
    return { error: "Nahrávanie sa nepodarilo pripraviť.", id: null, targets: null };
  }
  return { error: null, id, targets: { file, poster, thumb } };
}

const finalizeSchema = kindAndType.and(
  z.object({
    id: z.string().uuid(),
    name: z.string().trim().min(1, "Zadaj názov.").max(60, "Názov môže mať najviac 60 znakov."),
    width: z.number().int().min(1).max(7680),
    height: z.number().int().min(1).max(7680),
    minScrimPct: z.number().int().min(SCRIM_PCT_MIN).max(SCRIM_PCT_MAX),
  }),
);

/** The first bytes of a stored object, through a short-lived signed URL on the project's own host. */
async function headBytes(path: string): Promise<Uint8Array | null> {
  const supabase = await createClient();
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
  const origin = storageOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!data || !origin || new URL(data.signedUrl).origin !== origin) return null;
  try {
    const response = await fetch(data.signedUrl, {
      headers: { Range: "bytes=0-31" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    return new Uint8Array(await response.arrayBuffer()).subarray(0, 32);
  } catch {
    return null;
  }
}

/**
 * Turns uploaded objects into a background — only after checking what really
 * arrived: every object exists, sizes from Storage (not the client) are within
 * limits, and the first bytes are what the type claims. Anything off removes
 * the objects again. The new background becomes the active one.
 */
export async function finalizeBackgroundUpload(input: z.input<typeof finalizeSchema>): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  const parsed = finalizeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Neplatné údaje pozadia." };
  const { id, kind, mimeType, name, width, height, minScrimPct } = parsed.data;

  const supabase = await createClient();
  const storage = supabase.storage.from(BUCKET);
  const paths = backgroundPaths(user.id, id, kind, mimeType as BackgroundMimeType);
  const expected = [paths.file, paths.thumb, ...(paths.poster ? [paths.poster] : [])];
  const discard = async (error: string) => {
    await storage.remove(expected);
    return { error };
  };

  const { data: listed } = await storage.list(user.id, { search: id, limit: 10 });
  const sizeOf = (path: string) => {
    const object = listed?.find((entry) => `${user.id}/${entry.name}` === path);
    return typeof object?.metadata?.size === "number" ? (object.metadata.size as number) : null;
  };
  const fileSize = sizeOf(paths.file);
  const previewSizes = [paths.thumb, ...(paths.poster ? [paths.poster] : [])].map(sizeOf);
  if (fileSize === null || previewSizes.some((size) => size === null)) {
    return discard("Súbor sa nenahral celý. Skús to znova.");
  }
  const fileLimit = kind === "image" ? MAX_BACKGROUND_PHOTO_BYTES : MAX_BACKGROUND_FILE_BYTES;
  if (fileSize > fileLimit || previewSizes.some((size) => size! > MAX_PREVIEW_BYTES)) {
    return discard("Súbor je väčší, ako je povolené.");
  }

  const [fileHead, ...previewHeads] = await Promise.all(expected.map(headBytes));
  if (!sniffMatchesDeclared(fileHead ? sniffMedia(fileHead) : null, mimeType)) {
    return discard(kind === "image" ? "Toto nie je fotka JPEG." : "Toto nie je video MP4 ani MOV.");
  }
  if (previewHeads.some((head) => !head || sniffMedia(head) !== "image/jpeg")) {
    return discard("Náhľad sa nepodarilo uložiť. Skús to znova.");
  }

  const { error } = await supabase.from("backgrounds").insert({
    id,
    user_id: user.id,
    kind,
    name,
    storage_path: paths.file,
    poster_path: paths.poster,
    size_bytes: fileSize,
    width,
    height,
    min_scrim_pct: minScrimPct,
    scrim_pct: Math.max(DEFAULT_SCRIM_PCT, minScrimPct),
  });
  if (error) {
    return discard(
      error.message.includes("backgrounds_limit") ? "Máš 5 pozadí — najprv jedno zmaž." : "Pozadie sa nepodarilo uložiť.",
    );
  }

  await supabase.from("user_settings").upsert({ user_id: user.id, background_id: id }, { onConflict: "user_id" });
  revalidatePath("/", "layout");
  return { error: null };
}

/** Row first (an active one falls back to the built-in video via the FK), then its files. */
export async function deleteBackground(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: NOT_SIGNED_IN };
  if (!z.string().uuid().safeParse(id).success) return { error: "Neznáme pozadie." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("backgrounds")
    .delete()
    .eq("id", id)
    .select("storage_path, poster_path")
    .maybeSingle();
  if (error || !data) return { error: "Pozadie sa nepodarilo zmazať." };

  // If removing the files fails, the next upload's orphan clean-up takes them (no row any more).
  await supabase.storage
    .from(BUCKET)
    .remove([data.storage_path, `${user.id}/${id}-thumb.jpg`, ...(data.poster_path ? [data.poster_path] : [])]);
  revalidatePath("/", "layout");
  return { error: null };
}
