import { Square, SquareCheck, Stethoscope } from "lucide-react";

import type { CalendarItem } from "@/lib/calendar/calc/items";

/** Marks a task item in every view — tasks are told apart by shape, not by colour. */
export function TaskIcon({ done }: { done: boolean }) {
  const Icon = done ? SquareCheck : Square;
  return <Icon className="size-3.5 shrink-0 text-text-secondary" aria-label={done ? "Hotová úloha" : "Úloha"} />;
}

/**
 * Marks a check-up appointment (F8, layer "Zdravie"). Its teal is also a colour anyone can pick for an own event,
 * so the shape carries the meaning, like the task checkbox.
 */
export function CheckupIcon() {
  return <Stethoscope className="size-3.5 shrink-0 text-text-secondary" aria-label="Prehliadka" />;
}

/** The kind marker drawn before an item's title, if its kind has one. */
export function ItemKindIcon({ item }: { item: CalendarItem }) {
  if (item.kind === "task") return <TaskIcon done={item.taskDone} />;
  if (item.checkupId) return <CheckupIcon />;
  return null;
}
