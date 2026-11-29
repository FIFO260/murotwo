import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { CSV_VIEWS } from "@/lib/export/data";
import { CSV_VIEW_OPTIONS } from "@/lib/export/views";

describe("CSV_VIEW_OPTIONS", () => {
  it("offers exactly the views the export route can build, with the same labels", () => {
    expect(CSV_VIEW_OPTIONS.map(({ id, label }) => [id, label])).toEqual(
      Object.entries(CSV_VIEWS).map(([id, view]) => [id, view.label]),
    );
  });
});
