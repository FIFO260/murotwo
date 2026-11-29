"use client";

import { Plus } from "lucide-react";

import { useCreateAction } from "@/components/layout/CreateActionProvider";

/**
 * Mobile-only "+": follows the page (CreateActionProvider) — a new task on Úlohy, an event on Kalendár…, a new
 * transaction everywhere else (the evening entry, F6 QE). Desktop uses Topbar's "+".
 */
export function Fab() {
  const action = useCreateAction();

  return (
    <button
      type="button"
      onClick={action.run}
      aria-label={action.label}
      data-fab
      className="fixed bottom-[calc(var(--shell-bottom)+4.75rem)] right-4 z-30 flex size-14 items-center justify-center rounded-full bg-accent text-accent-foreground transition-opacity hover:opacity-90 lg:hidden"
    >
      <Plus className="size-6" />
    </button>
  );
}
