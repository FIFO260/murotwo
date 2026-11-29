"use client";

import { Trash2, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { GlassButton } from "@/components/glass";
import { cn } from "@/lib/utils";

/** Two-click destructive button (project rule since F3): first click arms, blur disarms. */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  icon: Icon = Trash2,
  disabled,
  describedBy,
  className,
  iconOnly,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  icon?: LucideIcon;
  disabled?: boolean;
  /** Id of the element naming what gets deleted, when the label alone doesn't say. */
  describedBy?: string;
  className?: string;
  /** Icon-only until armed (named by `label`); armed it also shows `confirmLabel`, so the 2nd click is deliberate. */
  iconOnly?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <>
      <GlassButton
        variant="ghost"
        disabled={disabled}
        aria-describedby={describedBy}
        aria-label={iconOnly && !armed ? label : undefined}
        className={cn(
          "justify-start px-2.5 py-1.5",
          iconOnly && !armed && "size-9 justify-center p-0",
          armed && "text-negative hover:text-negative",
          className,
        )}
        onBlur={() => setArmed(false)}
        onClick={() => (armed ? onConfirm() : setArmed(true))}
      >
        <Icon className="size-4" aria-hidden />
        {armed ? confirmLabel : iconOnly ? null : label}
      </GlassButton>
      {/* The label swap alone isn't reliably announced while focus stays on the button. */}
      <span className="sr-only" aria-live="polite">
        {armed ? confirmLabel : ""}
      </span>
    </>
  );
}
