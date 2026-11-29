import { connection } from "next/server";
import { Suspense } from "react";

import { SectionHeader, Skeleton } from "@/components/glass";
import { HabitsPageContent } from "@/components/habits/HabitsPageContent";
import { getGoalsForUser } from "@/lib/goals/queries";
import { getHabitsWithLogsForUser } from "@/lib/habits/queries";

async function HabitsSection() {
  // Nothing dynamic read yet at this point in the tree — explicit
  // connection() first, same Cache Components rule as every other page's
  // data section (habit logs carry dates compared against "today" deeper
  // in the render).
  await connection();

  const [habits, goals] = await Promise.all([getHabitsWithLogsForUser(), getGoalsForUser()]);

  return <HabitsPageContent initialHabits={habits} goals={goals} />;
}

function HabitsSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}

export default function HabitsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Návyky" description="Denné, týždenné a vlastné návyky s históriou a streakmi." />
      <Suspense fallback={<HabitsSkeleton />}>
        <HabitsSection />
      </Suspense>
    </div>
  );
}
