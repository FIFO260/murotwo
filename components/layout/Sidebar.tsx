"use client";

import { ChevronLeft, ChevronRight, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { logout } from "@/lib/auth/actions";
import { glassSurface } from "@/lib/glass";
import { NAV_ITEMS, isNavItemActive } from "@/lib/nav-items";
import { cn } from "@/lib/utils";

const COLLAPSE_KEY = "sidebar-collapsed";

export function Sidebar() {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  // Read the saved preference after mount only — collapsed starts false on
  // both server and first client render (no flash), then snaps to the
  // visitor's own choice. Not worth a cookie round-trip for a pure UI
  // preference with no server-rendered dependency on it. localStorage has
  // no server equivalent, so this genuinely can't move to a lazy useState
  // initializer the way ThemeSwitcher's cookie-backed read did — intentional
  // exception to react-hooks/set-state-in-effect.
  useEffect(() => {
    const saved = localStorage.getItem(COLLAPSE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === "1") setCollapsed(true);
  }, []);

  function toggle() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      return next;
    });
  }

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col gap-1 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))]",
        // The width animation is layout work every frame: only for those who don't ask for reduced motion.
        "motion-safe:transition-[width] lg:flex",
        collapsed ? "w-[76px]" : "w-60",
      )}
    >
      <div className={glassSurface("strong", "flex h-full flex-col gap-1 p-3")}>
        <div className="flex items-center justify-between gap-2 px-2 pb-3">
          {!collapsed && (
            <span className="font-display text-sm font-semibold text-text-primary">Life Dashboard</span>
          )}
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Rozbaliť navigáciu" : "Zbaliť navigáciu"}
            className="ml-auto flex size-7 shrink-0 items-center justify-center rounded-glass-sm text-text-muted hover:bg-white/5 hover:text-text-primary"
          >
            {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(pathname, item.href);

            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-glass-sm px-2.5 py-2 text-sm font-medium transition-opacity",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-text-secondary hover:bg-white/5 hover:text-text-primary",
                )}
              >
                <Icon className="size-4.5 shrink-0" aria-hidden />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <form action={logout}>
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-glass-sm px-2.5 py-2 text-sm text-text-muted hover:bg-white/5 hover:text-text-primary"
          >
            <LogOut className="size-4.5 shrink-0" aria-hidden />
            {!collapsed && <span>Odhlásiť sa</span>}
          </button>
        </form>
      </div>
    </aside>
  );
}
