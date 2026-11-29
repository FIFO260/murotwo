import { Suspense } from "react";

import { SecurityContent } from "@/components/security/SecurityContent";
import { SectionHeader, Skeleton } from "@/components/glass";
import { getSessionState } from "@/lib/auth/dal";
import { getVerifiedTotpFactors } from "@/lib/auth/mfa/queries";
import { toLocalISODateFromInstant } from "@/lib/dates";
import { formatIsoDate } from "@/lib/format";

async function SecuritySection() {
  // AuthGate already let this session in; the aal decides what it may change here.
  const [session, factors] = await Promise.all([getSessionState(), getVerifiedTotpFactors()]);
  return (
    <SecurityContent
      isAal2={session?.aal === "aal2"}
      factors={factors.map((factor) => ({
        id: factor.id,
        name: factor.name,
        addedLabel: formatIsoDate(toLocalISODateFromInstant(factor.createdAt)),
      }))}
    />
  );
}

function SecuritySkeleton() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Skeleton className="h-60 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

/** Permanent home of sign-in security; F7 /nastavenia only links here (plan F5.5 §4). */
export default function SecurityPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Zabezpečenie" description="Overovanie kódom pri prihlásení a prihlásené zariadenia." />
      <Suspense fallback={<SecuritySkeleton />}>
        <SecuritySection />
      </Suspense>
    </div>
  );
}
