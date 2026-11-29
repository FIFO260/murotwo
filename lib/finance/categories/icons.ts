import type { LucideIcon } from "lucide-react";
import {
  Banknote,
  Car,
  Circle,
  CircleEllipsis,
  Clapperboard,
  Fuel,
  HandCoins,
  HeartPulse,
  Home,
  Laptop,
  Pill,
  PiggyBank,
  ShoppingBag,
  ShoppingCart,
  Stethoscope,
  Tag,
  TrainFront,
  TrendingUp,
  UtensilsCrossed,
  Wifi,
  Wrench,
  Zap,
} from "lucide-react";

/**
 * A curated, named icon set rather than an arbitrary lucide-react name typed
 * as text — keeps the bundle from pulling in the entire icon library via a
 * dynamic `import * as icons` lookup, and avoids silently falling back to a
 * generic icon on a typo.
 */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Banknote,
  Car,
  Circle,
  CircleEllipsis,
  Clapperboard,
  Fuel,
  HandCoins,
  HeartPulse,
  Home,
  Laptop,
  Pill,
  PiggyBank,
  ShoppingBag,
  ShoppingCart,
  Stethoscope,
  Tag,
  TrainFront,
  TrendingUp,
  UtensilsCrossed,
  Wifi,
  Wrench,
  Zap,
};

export const CATEGORY_ICON_NAMES = Object.keys(CATEGORY_ICONS);

export function resolveCategoryIcon(name: string): LucideIcon {
  return CATEGORY_ICONS[name] ?? Tag;
}
