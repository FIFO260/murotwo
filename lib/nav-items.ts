import type { LucideIcon } from "lucide-react";
import { Calendar, LayoutGrid, Repeat, Settings, ShieldCheck, Target, Wallet, CheckSquare } from "lucide-react";

export type NavItem = {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
};

/**
 * The one list behind the sidebar, the bottom nav, its "Viac" sheet and the palette. Every module route exists
 * since F7, so there's no "čoskoro" state any more — the "Viac" sheet once kept its own disabled rows and drifted
 * (iPhone test, F7 block I). nav-items.test.ts checks each href has a page.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { id: "overview", label: "Prehľad", href: "/", icon: LayoutGrid },
  { id: "financie", label: "Financie", href: "/financie", icon: Wallet },
  { id: "ulohy", label: "Úlohy", href: "/ulohy", icon: CheckSquare },
  { id: "ciele", label: "Ciele", href: "/ciele", icon: Target },
  // Not Target (used for Ciele above) and not Flame (already the streak
  // icon inside HabitsTodayCard) — confirmed live: both sidebar and the
  // mobile "Viac" sheet showed Ciele/Návyky with the identical icon.
  { id: "navyky", label: "Návyky", href: "/navyky", icon: Repeat },
  { id: "kalendar", label: "Kalendár", href: "/kalendar", icon: Calendar },
  { id: "zabezpecenie", label: "Zabezpečenie", href: "/zabezpecenie", icon: ShieldCheck },
  { id: "nastavenia", label: "Nastavenia", href: "/nastavenia", icon: Settings },
];

/** Bottom nav shows fewer items than the sidebar; the rest live in "Viac". */
export const BOTTOM_NAV_PRIMARY_IDS = ["overview", "financie", "ulohy"] as const;

const isPrimary = (item: NavItem) => (BOTTOM_NAV_PRIMARY_IDS as readonly string[]).includes(item.id);
export const BOTTOM_NAV_PRIMARY: readonly NavItem[] = NAV_ITEMS.filter(isPrimary);
export const BOTTOM_NAV_MORE: readonly NavItem[] = NAV_ITEMS.filter((item) => !isPrimary(item));

/** Sub-routes count too (/kalendar/zdroje lit nothing — A17); "/" only matches itself. */
export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}
