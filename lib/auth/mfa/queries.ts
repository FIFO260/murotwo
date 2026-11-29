import "server-only";

import { createClient } from "@/lib/supabase/server";

export type TotpFactor = {
  id: string;
  name: string;
  createdAt: string;
};

/**
 * The user's verified TOTP factors, oldest first. Auth API only — never a
 * public.* table, so it works for an aal1 session after RLS requires aal2
 * (plan F5.5 §5). Callers check the session first.
 */
export async function getVerifiedTotpFactors(): Promise<TotpFactor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error || !data) return [];

  return data.totp
    .map((factor) => ({ id: factor.id, name: factor.friendly_name ?? "Autentifikátor", createdAt: factor.created_at }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
