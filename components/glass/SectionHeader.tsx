import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SectionHeaderProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  /** Drop the description below `sm:` where a page's own content needs the height (calendar — A17). */
  hideDescriptionOnPhone?: boolean;
  className?: string;
  /**
   * "page" (default): the page's one h1. "card": a card's title — h2 at the card step of the scale (`text-lg`).
   * Cards used to reuse the page h1, so pages had several h1s and card titles at page-title size (F7 block A).
   */
  level?: "page" | "card";
};

export function SectionHeader({
  title,
  description,
  action,
  hideDescriptionOnPhone,
  className,
  level = "page",
}: SectionHeaderProps) {
  const isCard = level === "card";
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div>
        {/* level "page": the page's one h1 (there was no h1 in the shell before — /impeccable audit). */}
        {/* The page's top step (block L): it used to be text-lg, the same as every card and dialog title, so
            a page had no clear title. Cards/dialogs stay text-lg, card sub-headings text-sm/base. */}
        {isCard ? (
          <h2 className="text-balance font-display text-lg font-semibold text-text-primary">{title}</h2>
        ) : (
          <h1 className="text-balance font-display text-xl font-semibold text-text-primary sm:text-2xl">{title}</h1>
        )}
        {/* Full white: this sits directly on the raw video/scrim background,
            not inside a glass fill, so none of DESIGN.md's measured
            glass-surface contrast guarantees apply — text-muted measured
            ~2.67:1 there (/impeccable audit P1), text-secondary still 3.9:1
            on bright frames (F5 A17); white holds ≥ 4.8:1. */}
        {description && (
          <p
            className={cn(
              // Inside a card the glass floor holds, so the description can step down to secondary.
              "text-pretty text-sm",
              isCard ? "text-text-secondary" : "text-text-primary",
              hideDescriptionOnPhone && "max-sm:hidden",
            )}
          >
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
