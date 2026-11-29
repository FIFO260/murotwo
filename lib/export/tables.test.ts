import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { SCHEMA_VERSION } from "@/lib/export/schema-version";
import { columnKey, EXCLUDED_TABLES, EXPORT_TABLES, FORBIDDEN_COLUMN } from "@/lib/export/tables";

/** Tables and their columns as the generated types know them (lib/types/database.ts, public schema). */
function schemaTables(): Map<string, string[]> {
  const source = readFileSync(join(import.meta.dirname, "../types/database.ts"), "utf8");
  const publicSchema = source.slice(source.indexOf("  public: {"));
  const tables = publicSchema.slice(publicSchema.indexOf("    Tables: {"), publicSchema.indexOf("    Views: {"));
  const result = new Map<string, string[]>();
  for (const match of tables.matchAll(/\n {6}(\w+): \{\n {8}Row: \{\n([\s\S]*?)\n {8}\}/g)) {
    result.set(match[1], match[2].split("\n").map((line) => line.trim().split(":")[0]));
  }
  return result;
}

describe("export tables", () => {
  const schema = schemaTables();

  it("covers every table of the schema — exported or excluded with a reason", () => {
    expect(schema.size).toBeGreaterThan(25);
    for (const table of schema.keys()) {
      const covered = table in EXPORT_TABLES || table in EXCLUDED_TABLES;
      expect(covered, `${table} is neither exported nor excluded`).toBe(true);
    }
  });

  it("only names columns that exist", () => {
    for (const [table, columns] of Object.entries(EXPORT_TABLES)) {
      for (const column of columns) {
        expect(schema.get(table), `${table}.${column}`).toContain(columnKey(column));
      }
    }
  });

  it("never exports credentials, tokens or internal hashes", () => {
    for (const [table, columns] of Object.entries(EXPORT_TABLES)) {
      for (const column of columns) expect(column, `${table}.${column}`).not.toMatch(FORBIDDEN_COLUMN);
    }
    expect(EXPORT_TABLES.calendar_sources).not.toContain("credentials_encrypted");
    expect(EXPORT_TABLES.calendar_sources).not.toContain("settings");
    expect("external_events" in EXPORT_TABLES).toBe(false);
  });

  it("casts the numeric(28,10) columns to text", () => {
    expect(EXPORT_TABLES.investment_transactions).toContain("quantity::text");
    expect(EXPORT_TABLES.asset_prices).toContain("close::text");
  });
});

describe("SCHEMA_VERSION", () => {
  it("is the newest migration", () => {
    const newest = readdirSync(join(import.meta.dirname, "../../supabase/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .sort()
      .at(-1)!;
    expect(newest.startsWith(SCHEMA_VERSION)).toBe(true);
  });
});
