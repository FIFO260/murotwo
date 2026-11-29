"use client";

import { LogOut, Plus, ShieldAlert, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { TotpEnrollment } from "@/components/auth/TotpEnrollment";
import { ConfirmButton } from "@/components/calendar/ConfirmButton";
import { GlassButton, GlassCard } from "@/components/glass";
import { removeTotpFactor, signOutOtherSessions } from "@/lib/auth/mfa/actions";
import { BACKUP_FACTOR_NAME, PRIMARY_FACTOR_NAME } from "@/lib/auth/mfa/schemas";
import { useServerAction } from "@/lib/hooks/useServerAction";

type FactorRow = { id: string; name: string; addedLabel: string };

function suggestName(factors: FactorRow[]): string {
  const names = new Set(factors.map((factor) => factor.name));
  if (!names.has(PRIMARY_FACTOR_NAME)) return PRIMARY_FACTOR_NAME;
  if (!names.has(BACKUP_FACTOR_NAME)) return BACKUP_FACTOR_NAME;
  return "";
}

export function SecurityContent({ factors, isAal2 }: { factors: FactorRow[]; isAal2: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const wasAdding = useRef(false);

  // Closing the enrollment (done or cancelled) hands focus back to the button that opened it.
  useEffect(() => {
    if (wasAdding.current && !adding) addButtonRef.current?.focus();
    wasAdding.current = adding;
  }, [adding]);
  const remove = useServerAction(removeTotpFactor, {
    successMessage: "Faktor odstránený — vymaž aj jeho položku v aplikácii na overovanie.",
  });
  const signOutOthers = useServerAction(signOutOtherSessions, {
    successMessage: "Ostatné zariadenia sú odhlásené.",
  });
  // A further factor needs aal2; the very first one only the password (Supabase rule).
  const canAdd = isAal2 || factors.length === 0;
  const suggested = suggestName(factors);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <GlassCard className="flex h-auto flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-base font-semibold text-text-primary">Overovanie kódom</h2>
          <p className="text-sm text-text-secondary">
            Pri prihlásení zadáš okrem hesla 6-miestny kód z ktoréhokoľvek faktora.
          </p>
        </div>

        {factors.length === 0 && (
          <p className="flex gap-2 text-sm text-text-primary">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            Zatiaľ ho nemáš nastavené — na prihlásenie stačí heslo.
          </p>
        )}
        {factors.length === 1 && !adding && (
          <p className="flex gap-2 text-sm text-text-primary">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            Máš len jeden faktor. Pridaj záložný — bez neho ťa strata telefónu odreže od appky.
          </p>
        )}

        {factors.length > 0 && (
          <ul className="flex flex-col divide-y divide-white/10">
            {factors.map((factor) => (
              <li key={factor.id} className="flex items-center gap-3 py-2">
                <ShieldCheck className="size-4 shrink-0 text-positive" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p id={`factor-${factor.id}`} className="truncate text-sm font-medium text-text-primary">
                    {factor.name}
                  </p>
                  <p className="text-xs text-text-muted">pridaný {factor.addedLabel}</p>
                </div>
                {factors.length > 1 && isAal2 && (
                  <ConfirmButton
                    label="Odstrániť"
                    confirmLabel="Naozaj odstrániť?"
                    describedBy={`factor-${factor.id}`}
                    disabled={remove.isPending}
                    onConfirm={() => remove.run({ factorId: factor.id }).then(() => router.refresh())}
                  />
                )}
              </li>
            ))}
          </ul>
        )}

        {adding ? (
          <TotpEnrollment
            suggestedName={suggested}
            hint={
              suggested === BACKUP_FACTOR_NAME
                ? "Apple Passwords na Macu — pri hesle Upraviť → overovací kód → vložiť kľúč"
                : "aplikácia na overovanie v iPhone"
            }
            onEnrolled={(name) => {
              setAdding(false);
              toast.success(`Faktor „${name}“ je nastavený.`);
              router.refresh();
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          canAdd && (
            <GlassButton
              ref={addButtonRef}
              variant={factors.length < 2 ? "primary" : "secondary"}
              className="self-start"
              onClick={() => setAdding(true)}
            >
              <Plus className="size-4" aria-hidden />
              {factors.length === 0 ? "Nastaviť overovanie" : "Pridať faktor"}
            </GlassButton>
          )
        )}
      </GlassCard>

      <GlassCard className="flex h-auto flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-base font-semibold text-text-primary">Prihlásené zariadenia</h2>
          <p className="text-sm text-text-secondary">
            Odhlási všetky ostatné prehliadače a zariadenia. Toto ostane prihlásené.
          </p>
        </div>
        {isAal2 ? (
          <GlassButton
            variant="secondary"
            className="self-start"
            disabled={signOutOthers.isPending}
            onClick={() => signOutOthers.run()}
          >
            <LogOut className="size-4" aria-hidden />
            Odhlásiť ostatné zariadenia
          </GlassButton>
        ) : (
          <p className="text-sm text-text-muted">Dostupné po nastavení overovania kódom.</p>
        )}
      </GlassCard>
    </div>
  );
}
