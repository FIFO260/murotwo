"use client";

import { brightestSpot, fitWithin } from "@/lib/background/media";
import { MAX_BACKGROUND_FILE_BYTES, MAX_BACKGROUND_PHOTO_BYTES } from "@/lib/settings/background-files";
import { minScrimPctFor, type Rgb } from "@/lib/theme/glass-floor";

/**
 * Browser side of an upload (plan F7 §4): everything that needs the decoded
 * picture happens here — re-encoding photos, the video poster, the gallery
 * thumbnail and the brightness that sets the scrim floor. The server then
 * checks what actually arrived (finalizeBackgroundUpload).
 */

export type PreparedBackground = {
  kind: "image" | "video";
  mimeType: "image/jpeg" | "video/mp4" | "video/quicktime";
  file: Blob;
  poster: Blob | null;
  thumb: Blob;
  width: number;
  height: number;
  minScrimPct: number;
  /** blob: URL for the preview in the dialog — revoke when done. */
  previewUrl: string;
};

export class PrepareError extends Error {}

const MAX_PHOTO_EDGE = 3840;
const POSTER_EDGE = 1280;
const THUMB_EDGE = 480;
/** One pixel at this width is about one glass blur radius on a desktop screen. */
const BRIGHTNESS_WIDTH = 64;
/** Same as the 40 MB guard in the shape: decoding a bigger photo can take a phone down. */
const MAX_PHOTO_INPUT_BYTES = 40 * 1024 * 1024;

const VIDEO_EXT = /\.(mp4|m4v|mov)$/i;
const IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;

type FileKind = { kind: "image" | "video"; videoType?: "video/mp4" | "video/quicktime" };

export function classifyFile(file: File): FileKind | null {
  if (file.type === "video/quicktime" || /\.mov$/i.test(file.name)) {
    return { kind: "video", videoType: "video/quicktime" };
  }
  if (file.type === "video/mp4" || VIDEO_EXT.test(file.name)) return { kind: "video", videoType: "video/mp4" };
  if (/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || IMAGE_EXT.test(file.name)) return { kind: "image" };
  return null;
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new PrepareError("Tento prehliadač nevie spracovať obrázok.");
  return { canvas, context };
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new PrepareError("Obrázok sa nepodarilo uložiť."))),
      "image/jpeg",
      quality,
    ),
  );
}

type Drawable = HTMLImageElement | HTMLVideoElement;

async function drawJpeg(source: Drawable, width: number, height: number, maxEdge: number, quality: number) {
  const size = fitWithin(width, height, maxEdge);
  const { canvas, context } = canvasOf(size.width, size.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, size.width, size.height);
  return { blob: await toJpeg(canvas, quality), canvas, ...size };
}

function brightestOf(source: Drawable, width: number, height: number): Rgb {
  const size = fitWithin(width, height, BRIGHTNESS_WIDTH);
  const { context } = canvasOf(size.width, size.height);
  context.drawImage(source, 0, 0, size.width, size.height);
  return brightestSpot(context.getImageData(0, 0, size.width, size.height).data);
}

function brighter(a: Rgb, b: Rgb): Rgb {
  const score = (c: Rgb) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return score(b) > score(a) ? b : a;
}

function waitFor(target: EventTarget, event: string, ms = 15_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new PrepareError("Spracovanie trvalo príliš dlho.")), ms);
    target.addEventListener(event, () => (clearTimeout(timer), resolve()), { once: true });
    target.addEventListener("error", () => (clearTimeout(timer), reject(new PrepareError("decode"))), { once: true });
  });
}

export async function preparePhoto(file: File): Promise<PreparedBackground> {
  if (file.size > MAX_PHOTO_INPUT_BYTES) throw new PrepareError("Fotka má viac ako 40 MB — nahraj menšiu.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    try {
      await waitFor(image, "load");
    } catch {
      throw new PrepareError(
        /heic|heif/i.test(file.type + file.name)
          ? "HEIC tento prehliadač nevie otvoriť — exportuj fotku ako JPEG alebo ju nahraj z iPhonu."
          : "Fotku sa nepodarilo otvoriť. Skús ju uložiť ako JPEG.",
      );
    }
    const { naturalWidth: w, naturalHeight: h } = image;
    let encoded = await drawJpeg(image, w, h, MAX_PHOTO_EDGE, 0.85);
    for (const quality of [0.75, 0.65]) {
      if (encoded.blob.size <= MAX_BACKGROUND_PHOTO_BYTES) break;
      encoded = { ...encoded, blob: await toJpeg(encoded.canvas, quality) };
    }
    if (encoded.blob.size > MAX_BACKGROUND_PHOTO_BYTES) {
      throw new PrepareError("Fotka je aj po zmenšení väčšia ako 10 MB.");
    }
    const thumb = await drawJpeg(image, w, h, THUMB_EDGE, 0.8);
    return {
      kind: "image",
      mimeType: "image/jpeg",
      file: encoded.blob,
      poster: null,
      thumb: thumb.blob,
      width: encoded.width,
      height: encoded.height,
      minScrimPct: minScrimPctFor(brightestOf(image, w, h)),
      previewUrl: URL.createObjectURL(encoded.blob),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareVideo(
  file: File,
  videoType: "video/mp4" | "video/quicktime",
): Promise<PreparedBackground> {
  if (file.size > MAX_BACKGROUND_FILE_BYTES) {
    const mb = new Intl.NumberFormat("sk-SK", { maximumFractionDigits: 1 }).format(file.size / 1024 / 1024);
    throw new PrepareError(`Video má ${mb} MB — limit je 25 MB. Skráť ho alebo ho zmenši na 720p.`);
  }
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  try {
    try {
      await waitFor(video, "loadeddata");
    } catch {
      URL.revokeObjectURL(url);
      throw new PrepareError(
        "Toto video tento prehliadač nevie prehrať (často HEVC z iPhonu v Chrome) — " +
          "nahraj ho zo Safari alebo ho exportuj ako H.264.",
      );
    }
    const { videoWidth: w, videoHeight: h, duration } = video;
    const length = Number.isFinite(duration) && duration > 0 ? duration : 1;
    const posterAt = Math.min(1, length / 2);
    // Several frames: a video's brightest moment isn't necessarily its first second.
    let brightest: Rgb = { r: 0, g: 0, b: 0 };
    for (const time of [posterAt, length * 0.25, length * 0.5, length * 0.75]) {
      video.currentTime = time;
      await waitFor(video, "seeked");
      brightest = brighter(brightest, brightestOf(video, w, h));
    }
    video.currentTime = posterAt;
    await waitFor(video, "seeked");
    const poster = await drawJpeg(video, w, h, POSTER_EDGE, 0.8);
    const thumb = await drawJpeg(video, w, h, THUMB_EDGE, 0.8);
    return {
      kind: "video",
      mimeType: videoType,
      file,
      poster: poster.blob,
      thumb: thumb.blob,
      width: w,
      height: h,
      minScrimPct: minScrimPctFor(brightest),
      previewUrl: URL.createObjectURL(poster.blob),
    };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** Straight to Storage with the one-time signed URL — the app's server never carries the file. */
export async function putToSignedUrl(signedUrl: string, body: Blob, contentType: string): Promise<void> {
  const response = await fetch(signedUrl, {
    method: "PUT",
    headers: { "content-type": contentType, "x-upsert": "false" },
    body,
  });
  if (!response.ok) throw new PrepareError("Nahrávanie zlyhalo. Skús to znova.");
}
