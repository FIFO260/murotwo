"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";

import { GlassButton } from "@/components/glass";
import { nextMonthISO, previousMonthISO } from "@/lib/dates";
import { formatMonthLabel } from "@/lib/format";

export function BudgetsMonthSwitcher({ month }: { month: string }) {
  const router = useRouter();

  return (
    <div className="flex items-center gap-2">
      <GlassButton
        variant="ghost"
        aria-label="Predchádzajúci mesiac"
        onClick={() => router.push(`/financie/rozpocty?month=${previousMonthISO(month)}`)}
      >
        <ChevronLeft className="size-4" />
      </GlassButton>
      <span className="min-w-36 text-center font-display text-lg font-semibold text-text-primary">
        {formatMonthLabel(month)}
      </span>
      <GlassButton
        variant="ghost"
        aria-label="Nasledujúci mesiac"
        onClick={() => router.push(`/financie/rozpocty?month=${nextMonthISO(month)}`)}
      >
        <ChevronRight className="size-4" />
      </GlassButton>
    </div>
  );
}
