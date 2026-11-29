"use client";

import { CircleCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { TotpEnrollment } from "@/components/auth/TotpEnrollment";
import { GlassButton } from "@/components/glass";
import { logout } from "@/lib/auth/actions";
import { BACKUP_FACTOR_NAME, PRIMARY_FACTOR_NAME } from "@/lib/auth/mfa/schemas";

type Step = "primary" | "backup" | "done";

const PRIMARY_HINT = "aplikácia na overovanie v iPhone";
const BACKUP_HINT = "Apple Passwords na Macu — pri hesle Upraviť → overovací kód → vložiť kľúč";

/**
 * First-time setup: the phone factor, then straight away the backup one —
 * Supabase TOTP has no recovery codes, so a second factor is the way back in
 * when the phone is gone (plan F5.5 §4).
 */
export function MfaSetupFlow() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("primary");
  const [names, setNames] = useState<string[]>([]);

  const enterApp = () => {
    router.replace("/");
    router.refresh();
  };

  if (step === "primary") {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm font-medium text-text-primary">Krok 1 z 2 · telefón</p>
        <TotpEnrollment
          suggestedName={PRIMARY_FACTOR_NAME}
          hint={PRIMARY_HINT}
          onEnrolled={(name) => {
            setNames([name]);
            setStep("backup");
          }}
        />
        <GlassButton type="button" variant="ghost" className="self-start" onClick={() => logout()}>
          Odhlásiť sa
        </GlassButton>
      </div>
    );
  }

  if (step === "backup") {
    return (
      <div className="flex flex-col gap-4">
        <p className="flex items-center gap-2 text-sm text-text-primary">
          <CircleCheck className="size-4 text-positive" aria-hidden />
          Faktor „{names[0]}“ je nastavený.
        </p>
        <p className="text-sm font-medium text-text-primary">Krok 2 z 2 · záloha</p>
        <p className="text-sm text-text-secondary">
          Keď telefón stratíš, prihlásiš sa kódom zo zálohy. Bez nej ostáva len obnova cez Supabase dashboard.
        </p>
        <TotpEnrollment
          suggestedName={BACKUP_FACTOR_NAME}
          hint={BACKUP_HINT}
          onEnrolled={(name) => {
            setNames((current) => [...current, name]);
            setStep("done");
          }}
          onCancel={enterApp}
          cancelLabel="Preskočiť — pridám neskôr"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-2 text-sm text-text-primary">
        <CircleCheck className="size-4 text-positive" aria-hidden />
        Oba faktory sú nastavené.
      </p>
      <ul className="flex flex-col gap-1 text-sm text-text-secondary">
        <li>
          <span className="text-text-primary">{names[0]}</span> — {PRIMARY_HINT}
        </li>
        <li>
          <span className="text-text-primary">{names[1]}</span> — Apple Passwords na Macu
        </li>
      </ul>
      <p className="text-sm text-text-secondary">Pri prihlásení platí kód z ktoréhokoľvek z nich.</p>
      <GlassButton variant="primary" onClick={enterApp}>
        Pokračovať do appky
      </GlassButton>
    </div>
  );
}
