import { Suspense } from "react";
import { redirect } from "next/navigation";

import { AuthScreen, AuthScreenFallback } from "@/components/auth/AuthScreen";
import { MfaSetupFlow } from "@/components/auth/MfaSetupFlow";
import { getPartialSession } from "@/lib/auth/dal";

/** Only for a user without any verified factor — further factors are added on /zabezpecenie. */
async function SetupContent() {
  const session = await getPartialSession();
  if (!session) redirect("/prihlasenie");
  if (session.hasVerifiedFactor) redirect(session.aal === "aal2" ? "/zabezpecenie" : "/prihlasenie/overenie");

  return <MfaSetupFlow />;
}

export default function NastaveniePage() {
  return (
    <AuthScreen
      title="Overovanie kódom"
      description="Okrem hesla budeš pri prihlásení zadávať 6-miestny kód z aplikácie. Nastavíš dva: telefón a zálohu."
      wide
    >
      <Suspense fallback={<AuthScreenFallback />}>
        <SetupContent />
      </Suspense>
    </AuthScreen>
  );
}
