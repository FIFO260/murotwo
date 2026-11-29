import { Suspense } from "react";
import { redirect } from "next/navigation";

import { AuthScreen, AuthScreenFallback } from "@/components/auth/AuthScreen";
import { TotpVerifyForm } from "@/components/auth/TotpVerifyForm";
import { getPartialSession } from "@/lib/auth/dal";
import { getVerifiedTotpFactors } from "@/lib/auth/mfa/queries";

/** Reads only the Auth API — must render for an aal1 session that RLS lets read no table. */
async function VerifyContent() {
  const session = await getPartialSession();
  if (!session) redirect("/prihlasenie");
  if (session.aal === "aal2") redirect("/");
  if (!session.hasVerifiedFactor) redirect("/prihlasenie/nastavenie");

  const factors = await getVerifiedTotpFactors();
  return <TotpVerifyForm hasBackupFactor={factors.length > 1} />;
}

export default function OvereniePage() {
  return (
    <AuthScreen title="Overenie" description="Heslo sedí. Teraz ešte aktuálny kód z aplikácie na overovanie.">
      <Suspense fallback={<AuthScreenFallback />}>
        <VerifyContent />
      </Suspense>
    </AuthScreen>
  );
}
