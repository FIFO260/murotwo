import type { ReactNode } from "react";

import { FinanceSubNav } from "@/components/finance/FinanceSubNav";

export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <FinanceSubNav />
      {children}
    </div>
  );
}
