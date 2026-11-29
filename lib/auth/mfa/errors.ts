/**
 * Supabase Auth MFA errors → fixed Slovak messages. Generic on purpose: never
 * says whether a factor exists or why exactly a code was refused.
 */
export function totpErrorMessage(error: { code?: string; status?: number } | null | undefined): string {
  if (error?.status === 429 || error?.code === "over_request_rate_limit") {
    return "Príliš veľa pokusov, skús to o chvíľu.";
  }
  return "Kód nesedí alebo vypršal.";
}

export function enrollErrorMessage(error: { code?: string; status?: number } | null | undefined): string {
  if (error?.code === "mfa_factor_name_conflict") return "Faktor s týmto názvom už máš.";
  if (error?.code === "too_many_enrolled_mfa_factors") return "Máš už najvyšší povolený počet faktorov.";
  if (error?.code === "insufficient_aal") return "Najprv sa over kódom z existujúceho faktora.";
  if (error?.status === 429 || error?.code === "over_request_rate_limit") {
    return "Príliš veľa pokusov, skús to o chvíľu.";
  }
  return "Overovanie sa nepodarilo nastaviť.";
}
