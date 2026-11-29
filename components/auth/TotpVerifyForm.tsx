"use client";

import { useRef, useState, type FormEvent } from "react";

import { TotpCodeField } from "@/components/auth/TotpCodeField";
import { GlassButton } from "@/components/glass";
import { logout } from "@/lib/auth/actions";
import { verifySignInCode } from "@/lib/auth/mfa/actions";
import { totpCodeSchema } from "@/lib/auth/mfa/schemas";

/**
 * Second sign-in step: one code field. Which factor the code came from is the
 * server's problem (it tries each), not a choice the user has to get right.
 */
export function TotpVerifyForm({ hasBackupFactor }: { hasBackupFactor: boolean }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const refuse = (message: string) => {
    setError(message);
    setCode("");
    // Back to the field, not the (disabled) button — on a phone that keeps the keyboard up.
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = totpCodeSchema.safeParse(code);
    if (!parsed.success) {
      refuse(parsed.error.issues[0]?.message ?? "Zadaj 6-miestny kód z aplikácie.");
      return;
    }
    setError(null);
    setIsPending(true);
    try {
      // On success the action redirects into the app; it only returns on failure.
      const result = await verifySignInCode({ code: parsed.data });
      if (result.error) refuse(result.error);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <TotpCodeField id="totp-code" value={code} onChange={setCode} error={error} autoFocus inputRef={inputRef} />

      <GlassButton type="submit" variant="primary" disabled={isPending}>
        {isPending ? "Overujem…" : "Overiť"}
      </GlassButton>

      <p className="text-sm text-text-muted">
        {hasBackupFactor
          ? "Nemáš telefón? Zadaj kód zo zálohy — platí ktorýkoľvek z tvojich faktorov."
          : "Nemáš telefón a záloha chýba? Faktor sa dá odstrániť len v Supabase dashboarde (návod vo wiki)."}
      </p>
      <GlassButton type="button" variant="ghost" onClick={() => logout()}>
        Odhlásiť sa
      </GlassButton>
    </form>
  );
}
