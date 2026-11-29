"use client";

import { useAnimate, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The check-in reward (F4 critique): a short scale/opacity pulse when
 * `value` grows — never on mount, never on a decrease (un-checking isn't
 * a moment worth celebrating). transform/opacity only, skipped entirely
 * under prefers-reduced-motion, where the done tint alone carries it.
 */
export function PulseOnChange({ value, children, className }: { value: number; children: ReactNode; className?: string }) {
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const reduceMotion = useReducedMotion();
  const previous = useRef(value);

  useEffect(() => {
    const grew = value > previous.current;
    previous.current = value;
    if (!grew || reduceMotion || !scope.current) return;
    animate(scope.current, { scale: [1.3, 1], opacity: [0.55, 1] }, { duration: 0.4, ease: [0.16, 1, 0.3, 1] });
  }, [value, reduceMotion, animate, scope]);

  return (
    <span ref={scope} className={cn("inline-flex items-center", className)}>
      {children}
    </span>
  );
}
