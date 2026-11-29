import { resolveGoalIcon } from "@/lib/goals/icons";

/** Shared icon renderer — see components/habits/HabitIcon.tsx for why the lint disable lives here. */
export function GoalIcon({ name, className = "size-4" }: { name: string; className?: string }) {
  const Icon = resolveGoalIcon(name);
  // eslint-disable-next-line react-hooks/static-components
  return <Icon className={className} aria-hidden />;
}
