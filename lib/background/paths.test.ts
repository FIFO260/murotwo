import { describe, expect, it } from "vitest";

import { backgroundIdOf, backgroundPaths, orphanedObjects } from "@/lib/background/paths";

const USER = "11111111-1111-1111-1111-111111111111";
const ID = "22222222-2222-2222-2222-222222222222";

describe("backgroundPaths", () => {
  it("names a photo, an iPhone video and an MP4 inside the owner's folder", () => {
    expect(backgroundPaths(USER, ID, "image", "image/jpeg")).toEqual({
      file: `${USER}/${ID}.jpg`,
      poster: null,
      thumb: `${USER}/${ID}-thumb.jpg`,
    });
    expect(backgroundPaths(USER, ID, "video", "video/quicktime").file).toBe(`${USER}/${ID}.mov`);
    expect(backgroundPaths(USER, ID, "video", "video/mp4")).toMatchObject({
      file: `${USER}/${ID}.mp4`,
      poster: `${USER}/${ID}-poster.jpg`,
    });
  });
});

describe("backgroundIdOf", () => {
  it("reads the id from every object name of a background", () => {
    for (const name of [`${ID}.mov`, `${ID}-poster.jpg`, `${ID}-thumb.jpg`]) expect(backgroundIdOf(name)).toBe(ID);
    expect(backgroundIdOf("notes.txt")).toBeNull();
  });
});

describe("orphanedObjects", () => {
  const now = new Date("2026-11-28T12:00:00Z");
  const old = "2026-11-28T08:00:00Z";
  const fresh = "2026-11-28T11:30:00Z";

  it("lists objects of unknown ids older than 3 h, never known or fresh ones", () => {
    const other = "33333333-3333-3333-3333-333333333333";
    const objects = [
      { name: `${ID}.jpg`, created_at: old },
      { name: `${other}.mov`, created_at: old },
      { name: `${other}-thumb.jpg`, created_at: old },
      { name: "44444444-4444-4444-4444-444444444444.jpg", created_at: fresh },
      { name: "stray.txt", created_at: old },
    ];
    expect(orphanedObjects(objects, new Set([ID]), now)).toEqual([`${other}.mov`, `${other}-thumb.jpg`]);
  });
});
