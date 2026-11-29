import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Briefcase,
  Code,
  Dumbbell,
  Folder,
  GraduationCap,
  Heart,
  Home,
  Palette,
  Plane,
  Sparkles,
  Users,
} from "lucide-react";

/** Curated set, same reasoning as lib/finance/categories/icons.ts — no arbitrary icon-name text field. */
export const PROJECT_ICONS: Record<string, LucideIcon> = {
  Briefcase,
  GraduationCap,
  Home,
  Heart,
  Sparkles,
  Folder,
  Users,
  Plane,
  Dumbbell,
  BookOpen,
  Code,
  Palette,
};

export const PROJECT_ICON_NAMES = Object.keys(PROJECT_ICONS);

export function resolveProjectIcon(name: string): LucideIcon {
  return PROJECT_ICONS[name] ?? Folder;
}
