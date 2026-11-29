import { connection } from "next/server";
import { Suspense } from "react";

import { SectionHeader, Skeleton } from "@/components/glass";
import { GoalsPageContent } from "@/components/goals/GoalsPageContent";
import { getGoalsWithLinksForUser } from "@/lib/goals/queries";

async function GoalsSection() {
  // Milestones/linked habits compare due dates and adherence windows
  // against "today" deeper in the tree — connection() first, same rule as
  // every other data section.
  await connection();
  const goals = await getGoalsWithLinksForUser();
  return <GoalsPageContent initialGoals={goals} />;
}

function GoalsSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-20 w-full" />
    </div>
  );
}

export default function GoalsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Ciele" description="Ciele s míľnikmi, prepojenými úlohami a návykmi." />
      <Suspense fallback={<GoalsSkeleton />}>
        <GoalsSection />
      </Suspense>
    </div>
  );
}
