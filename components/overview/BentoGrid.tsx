"use client";

import { motion, useReducedMotion, type Variants } from "motion/react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Mobile-first single column, 2 columns from tablet, a real bento span map
 * from desktop. Pass `span` per child ("1" | "2" | "3" of 3 desktop
 * columns) — children are rendered in the phone importance order (today's
 * tasks → coming events → habits → weather → money → the rest), so no
 * separate mobile ordering is needed. Dense flow: on two columns a span-2
 * card next to a span-1 one would otherwise leave a hole.
 *
 * The stagger on mount is one of the three animation primitives the design
 * system actually commits to (see life-dashboard-dizajn-system.md's
 * Animácie section: "stagger kariet") — not a generic reveal added for its
 * own sake. It plays once per navigation to "/" (PageTransition already
 * keys the page by pathname), confirming "this is a fresh grouped view",
 * not a scroll-triggered repeat.
 */
export function BentoGrid({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: reduceMotion ? 0 : 0.06 } },
  };

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="grid grid-flow-row-dense grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {children}
    </motion.div>
  );
}

type BentoCellProps = {
  span?: 1 | 2 | 3;
  children: ReactNode;
  className?: string;
};

export function BentoCell({ span = 1, children, className }: BentoCellProps) {
  const reduceMotion = useReducedMotion();

  const item: Variants = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 10 },
    show: { opacity: 1, y: 0, transition: { duration: reduceMotion ? 0.12 : 0.3, ease: "easeOut" } },
  };

  return (
    <motion.div
      variants={item}
      className={cn(
        "h-full",
        span === 2 && "sm:col-span-2",
        span === 3 && "sm:col-span-2 lg:col-span-3",
        className,
      )}
    >
      {children}
    </motion.div>
  );
}
