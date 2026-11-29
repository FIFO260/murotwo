import { describe, expect, it } from "vitest";

import { assertNotProdSupabase, PROD_SUPABASE_REF } from "./prod-guard";

describe("assertNotProdSupabase", () => {
  it("allows another hosted project", () => {
    expect(() => assertNotProdSupabase("https://yourdevprojectref000.supabase.co")).not.toThrow();
    expect(() => assertNotProdSupabase("https://yourdevprojectref000.supabase.co/")).not.toThrow();
  });

  it("refuses the production project", () => {
    expect(() => assertNotProdSupabase(`https://${PROD_SUPABASE_REF}.supabase.co`)).toThrow(/PRODUCTION/);
  });

  it("refuses a missing or unrecognised URL", () => {
    expect(() => assertNotProdSupabase(undefined)).toThrow(/not set/);
    expect(() => assertNotProdSupabase("")).toThrow(/not set/);
    expect(() => assertNotProdSupabase(`http://${PROD_SUPABASE_REF}.supabase.co`)).toThrow(/not a https/);
    expect(() => assertNotProdSupabase(`https://${PROD_SUPABASE_REF}.supabase.co.evil.example`)).toThrow(/not a https/);
    expect(() => assertNotProdSupabase("https://example.com")).toThrow(/not a https/);
  });
});
