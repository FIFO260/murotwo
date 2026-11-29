import { resolveHabitIcon } from "@/lib/habits/icons";

/**
 * Shared icon renderer — resolveHabitIcon looks up a stable component
 * reference from a fixed module-level map, so nothing is actually created
 * during render; the lint rule can't see through the lookup (same reasoning
 * as components/finance/CategoryIcon.tsx), which is why the disable is
 * centralized here instead of at each call site.
 */
export function HabitIcon({ name, className = "size-4" }: { name: string; className?: string }) {
  const Icon = resolveHabitIcon(name);
  // eslint-disable-next-line react-hooks/static-components
  return <Icon className={className} aria-hidden />;
}
