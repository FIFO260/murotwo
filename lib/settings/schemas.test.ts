import { describe, expect, it } from "vitest";

import { displayNameSchema } from "@/lib/settings/schemas";

describe("displayNameSchema (M11)", () => {
  it("trims, and treats an empty name as no name", () => {
    expect(displayNameSchema.parse("  the owner  ")).toBe("the owner");
    expect(displayNameSchema.parse("")).toBeNull();
    expect(displayNameSchema.parse("   ")).toBeNull();
  });

  it("allows 40 characters, diacritics included, and refuses 41", () => {
    expect(displayNameSchema.parse("ž".repeat(40))).toBe("ž".repeat(40));
    expect(displayNameSchema.safeParse("x".repeat(41)).success).toBe(false);
  });
});
