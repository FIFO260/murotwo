import type { LucideIcon } from "lucide-react";
import { Briefcase, Car, GraduationCap, Heart, Home, Laptop, PiggyBank, Plane, Shield, Target } from "lucide-react";

/** Curated set, same reasoning as lib/tasks/projects/icons.ts — no arbitrary icon-name text field. */
export const GOAL_ICONS: Record<string, LucideIcon> = {
  Target,
  PiggyBank,
  Heart,
  GraduationCap,
  Briefcase,
  Home,
  Plane,
  // F6: shared with savings goals (rezerva, auto, technika).
  Shield,
  Car,
  Laptop,
};

export const GOAL_ICON_NAMES = Object.keys(GOAL_ICONS);

/** Picker labels — the Lucide component names are English identifiers, not UI copy. */
export const GOAL_ICON_LABELS_SK: Record<string, string> = {
  Target: "Terč",
  PiggyBank: "Sporenie",
  Heart: "Zdravie",
  GraduationCap: "Vzdelanie",
  Briefcase: "Práca",
  Home: "Domov",
  Plane: "Cestovanie",
  Shield: "Rezerva",
  Car: "Auto",
  Laptop: "Technika",
};

export function resolveGoalIcon(name: string): LucideIcon {
  return GOAL_ICONS[name] ?? Target;
}
