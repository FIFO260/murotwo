import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// The newest migration ends with a verbatim copy of migration_safety.sql (RLS,
// require_aal2, grants for authenticated, nothing for anon, FK rules), so a new
// table can't reach dev or prod without its grants — the 42501 that new
// Supabase projects threw at tables created before M8a (plan F7 §R3). Older
// migrations are immutable once applied, so they only must keep the grant check.

const MIGRATIONS = join(import.meta.dirname, "../migrations");
const FIRST_WITH_BLOCK = "20261126100000";

const block = readFileSync(join(import.meta.dirname, "migration_safety.sql"), "utf8").trim();
const migrations = readdirSync(MIGRATIONS)
  .filter((name) => name.endsWith(".sql") && name.slice(0, 14) >= FIRST_WITH_BLOCK)
  .sort();

describe("migration safety block", () => {
  it("covers at least M8a", () => {
    expect(migrations[0]).toMatch(new RegExp(`^${FIRST_WITH_BLOCK}_`));
  });

  it("the newest migration ends with the current safety block", () => {
    const newest = readFileSync(join(MIGRATIONS, migrations.at(-1)!), "utf8");
    expect(newest.trimEnd().endsWith(block)).toBe(true);
  });

  it.each(migrations)("%s checks the grants of authenticated and anon", (name) => {
    const sql = readFileSync(join(MIGRATIONS, name), "utf8");
    expect(sql).toContain("Tables missing select/insert/update/delete for authenticated");
    expect(sql).toContain("Relations accessible to anon");
  });
});
