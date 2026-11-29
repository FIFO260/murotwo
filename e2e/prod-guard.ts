/**
 * The production Supabase project's ref. Not a secret — it is the host of the
 * project's public URL — but the one thing e2e must never point at (plan F7
 * §17): tests create and delete data, and since F7 they belong to the separate
 * dev project. Shared with scripts/check-prod-migrations.mts.
 */
export const PROD_SUPABASE_REF = "yourprodprojectref00";

const PROJECT_URL = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/;

/**
 * Throws unless `url` is a hosted Supabase project URL that is not production.
 * Anything it can't recognise is refused too — a guard that lets unknown
 * shapes through would pass a typo'd or proxied prod URL.
 */
export function assertNotProdSupabase(url: string | undefined): void {
  if (!url) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set in .env.local — e2e needs the dev project's URL.");
  }
  const ref = PROJECT_URL.exec(url)?.[1];
  if (!ref) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not a https://<ref>.supabase.co project URL — refusing to run e2e.");
  }
  if (ref === PROD_SUPABASE_REF) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL points at the PRODUCTION project — e2e must never touch production data. Point .env.local at life-dashboard-dev.",
    );
  }
}
