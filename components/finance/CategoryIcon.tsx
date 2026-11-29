import { resolveCategoryIcon } from "@/lib/finance/categories/icons";

/**
 * Shared icon renderer for any category — resolveCategoryIcon looks up a
 * stable component reference from a fixed module-level map, so nothing is
 * actually created during render; the lint rule can't see through the
 * lookup, which is why every call site disables it here instead of at
 * each usage.
 */
export function CategoryIcon({ name, color, className = "size-4" }: { name: string; color: string; className?: string }) {
  const Icon = resolveCategoryIcon(name);
  // eslint-disable-next-line react-hooks/static-components
  return <Icon className={className} style={{ color }} aria-hidden />;
}
