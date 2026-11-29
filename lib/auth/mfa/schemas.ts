import { z } from "zod";

/** The two factors the enrollment flow suggests: authenticator on the iPhone, Apple Passwords on the Mac. */
export const PRIMARY_FACTOR_NAME = "Telefón";
export const BACKUP_FACTOR_NAME = "Záloha";

export const totpCodeSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, { error: "Zadaj 6-miestny kód z aplikácie." }));

export const factorIdSchema = z.object({ factorId: z.uuid({ error: "Neplatný faktor." }) });

/** Sign-in step: just the code — the server tries it against every verified factor. */
export const signInCodeSchema = z.object({ code: totpCodeSchema });

export const verifyTotpSchema = z.object({
  factorId: z.uuid({ error: "Neplatný faktor." }),
  code: totpCodeSchema,
});

export const startTotpEnrollmentSchema = z.object({
  friendlyName: z.string().trim().min(1, { error: "Zadaj názov." }).max(40, { error: "Najviac 40 znakov." }),
});

/**
 * What the authenticator shows as the entry's issuer — the factor name in it,
 * so "Telefón" and "Záloha" aren't two identical "Life Dashboard" rows when
 * Apple Passwords syncs both to the same devices.
 */
export function totpIssuer(friendlyName: string): string {
  return `Life Dashboard · ${friendlyName.trim()}`;
}

export type FactorIdInput = z.input<typeof factorIdSchema>;
export type SignInCodeInput = z.input<typeof signInCodeSchema>;
export type VerifyTotpInput = z.input<typeof verifyTotpSchema>;
export type StartTotpEnrollmentInput = z.input<typeof startTotpEnrollmentSchema>;
