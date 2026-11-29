import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  BACKGROUND_INPUT_ACCEPT,
  BACKGROUND_MIME_TYPES,
  isBackgroundMimeType,
  MAX_BACKGROUND_FILE_BYTES,
  storedExtension,
} from "@/lib/settings/background-files";

const MIGRATIONS = join(import.meta.dirname, "../../supabase/migrations");
const bucketMigration = readdirSync(MIGRATIONS).find((name) => name.includes("backgrounds_storage"))!;
const sql = readFileSync(join(MIGRATIONS, bucketMigration), "utf8");

describe("background file types", () => {
  it("are exactly the bucket's allowed_mime_types, and the size limit matches", () => {
    const insert = sql.match(
      /insert into storage\.buckets[\s\S]*?values \(\s*'backgrounds', 'backgrounds', false, (\d+),\s*array\[([^\]]*)\]\s*\)/,
    );
    expect(insert, "bucket insert in the M9 migration").not.toBeNull();
    expect(Number(insert![1])).toBe(MAX_BACKGROUND_FILE_BYTES);
    const bucketTypes = [...insert![2].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(bucketTypes).toEqual([...BACKGROUND_MIME_TYPES]);
  });

  it("covers what an iPhone sends: JPEG, PNG screenshots, QuickTime videos", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"]) {
      expect(isBackgroundMimeType(type), type).toBe(true);
    }
    expect(isBackgroundMimeType("image/heic")).toBe(false);
    expect(isBackgroundMimeType("video/x-matroska")).toBe(false);
  });

  it("lets the picker offer HEIC too (re-encoded to JPEG before upload)", () => {
    const accepted = BACKGROUND_INPUT_ACCEPT.split(",");
    expect(accepted).toEqual(expect.arrayContaining(["video/quicktime", "image/heic", ".heic"]));
  });

  it("stores photos as .jpg and keeps the video container", () => {
    expect(storedExtension("image", "image/png")).toBe("jpg");
    expect(storedExtension("video", "video/quicktime")).toBe("mov");
    expect(storedExtension("video", "video/mp4")).toBe("mp4");
  });
});
