import { Plus } from "lucide-react";
import { Suspense } from "react";

import { AccountForm } from "@/components/finance/AccountForm";
import { AccountsList } from "@/components/finance/AccountsList";
import { GlassButton, SectionHeader, Skeleton } from "@/components/glass";
import { getAccounts } from "@/lib/finance/accounts/queries";

async function AccountsSection() {
  const accounts = await getAccounts();
  return <AccountsList accounts={accounts} />;
}

function AccountsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}

export default function AccountsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title="Účty"
        description="Bežné, sporiace a ostatné účty, ktoré sleduješ."
        action={
          <AccountForm
            trigger={
              <GlassButton variant="primary">
                <Plus className="size-4" />
                Nový účet
              </GlassButton>
            }
          />
        }
      />
      <Suspense fallback={<AccountsSkeleton />}>
        <AccountsSection />
      </Suspense>
    </div>
  );
}
