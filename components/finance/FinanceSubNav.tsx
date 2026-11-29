"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { GlassPopover, GlassPopoverContent, GlassPopoverTrigger } from "@/components/glass";
import { cn } from "@/lib/utils";

// One shared sub-navigation for /financie (F6). Same quiet active state as GlassTabs (white label + accent
// underline), but real links — these are routes, not in-page panels.
//
// F7 block A (the owner): ten equal tabs were too many — six sat off-screen on a phone with nothing to say so. The
// sections visited daily or weekly stay in the row; the setup ones (accounts, categories) and the plan move to
// "Ďalšie". The row fades at an edge whenever more of it is hidden there.

type Item = { href: string; label: string };

const PRIMARY: Item[] = [
  { href: "/financie", label: "Prehľad" },
  { href: "/financie/transakcie", label: "Transakcie" },
  { href: "/financie/rozpocty", label: "Rozpočty" },
  { href: "/financie/platby", label: "Platby" },
  { href: "/financie/sporenie", label: "Sporenie" },
  { href: "/financie/dlhy", label: "Dlhy" },
  { href: "/financie/investicie", label: "Investície" },
];

const MORE: Item[] = [
  { href: "/financie/plan", label: "Plán" },
  { href: "/financie/ucty", label: "Účty" },
  { href: "/financie/kategorie", label: "Kategórie" },
];

const isActive = (pathname: string, href: string) =>
  href === "/financie" ? pathname === "/financie" : pathname === href || pathname.startsWith(`${href}/`);

const ITEM_CLASS =
  "touch-target block rounded-glass-sm px-3 py-1.5 text-sm font-medium focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]";
const ACTIVE_CLASS = "bg-[var(--glass-strong-bg)] text-text-primary shadow-[inset_0_-2px_0_0_var(--accent)]";
const IDLE_CLASS = "text-text-secondary hover:text-text-primary";

/** Which edges of the scrolling row hide more tabs — drives the fade there. */
function useHiddenEdges(scroller: React.RefObject<HTMLElement | null>, pathname: string) {
  const [edges, setEdges] = useState({ start: false, end: false });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const update = () =>
      setEdges({ start: el.scrollLeft > 1, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [scroller, pathname]);
  return edges;
}

export function FinanceSubNav() {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);
  const scroller = useRef<HTMLElement>(null);
  const edges = useHiddenEdges(scroller, pathname);
  const [moreOpen, setMoreOpen] = useState(false);
  // A section from "Ďalšie" that's open right now also shows in the row, so you can see where you are.
  const activeMore = MORE.find((item) => isActive(pathname, item.href));

  // On a phone the row scrolls sideways — keep the current section in view (Sporenie sat off-screen).
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);

  const fade = "black 0, black calc(100% - 2rem), transparent";
  const mask =
    edges.start && edges.end
      ? `linear-gradient(to right, transparent, black 2rem, black calc(100% - 2rem), transparent)`
      : edges.end
        ? `linear-gradient(to right, ${fade})`
        : edges.start
          ? `linear-gradient(to left, ${fade})`
          : undefined;

  return (
    <nav
      ref={scroller}
      aria-label="Financie"
      // -my/py: room for the tabs' 44 px touch area (touch-target) inside the row, which clips what overflows.
      className="-mx-3 -my-1.5 overflow-x-auto px-3 py-1.5 [scrollbar-width:none] sm:mx-0 sm:px-0"
      style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
    >
      <ul className="inline-flex min-w-max items-center gap-1 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-1">
        {[...PRIMARY, ...(activeMore ? [activeMore] : [])].map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                ref={active ? activeRef : undefined}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(ITEM_CLASS, active ? ACTIVE_CLASS : IDLE_CLASS)}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
        <li>
          <GlassPopover open={moreOpen} onOpenChange={setMoreOpen}>
            <GlassPopoverTrigger className={cn(ITEM_CLASS, IDLE_CLASS, "flex items-center gap-1")}>
              Ďalšie
              <ChevronDown className="size-3.5" aria-hidden />
            </GlassPopoverTrigger>
            <GlassPopoverContent align="end" className="w-44 p-1">
              <ul className="flex flex-col gap-0.5">
                {MORE.map((item) => {
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setMoreOpen(false)}
                        className={cn(ITEM_CLASS, active ? ACTIVE_CLASS : IDLE_CLASS, "hover:bg-white/5")}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </GlassPopoverContent>
          </GlassPopover>
        </li>
      </ul>
    </nav>
  );
}
