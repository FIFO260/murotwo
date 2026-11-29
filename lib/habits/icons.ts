import type { LucideIcon } from "lucide-react";
import { Activity, BookOpen, Brain, Dumbbell, GlassWater, Guitar, Moon, PenLine, Repeat, Sun } from "lucide-react";

/**
 * Curated set, same reasoning as lib/tasks/projects/icons.ts — no arbitrary icon-name text field. `Repeat` is
 * HabitFormDialog's default and was missing here, so a new habit's select had no matching item (empty
 * trigger) and every default habit got the fallback glyph (F4 polish).
 */
export const HABIT_ICONS: Record<string, LucideIcon> = {
  Repeat,
  Dumbbell,
  GlassWater,
  BookOpen,
  Brain,
  Moon,
  Sun,
  PenLine,
  Activity,
  Guitar,
};

export const HABIT_ICON_NAMES = Object.keys(HABIT_ICONS);

/** Picker labels — the Lucide component names are English identifiers, not UI copy. */
export const HABIT_ICON_LABELS_SK: Record<string, string> = {
  Repeat: "Opakovanie",
  Dumbbell: "Cvičenie",
  GlassWater: "Voda",
  BookOpen: "Čítanie",
  Brain: "Myseľ",
  Moon: "Spánok",
  Sun: "Ráno",
  PenLine: "Písanie",
  Activity: "Pohyb",
  Guitar: "Hudba",
};

export function resolveHabitIcon(name: string): LucideIcon {
  return HABIT_ICONS[name] ?? Repeat;
}
