"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";

import { GlassButton, GlassCheckbox, GlassInput } from "@/components/glass";
import { formatIsoDate } from "@/lib/format";
import type { Milestone } from "@/types/goals";
import { cn } from "@/lib/utils";

/**
 * Sorted chronologically (due date first, undated at the end, then
 * created order) — not drag-reorderable, per the F4 plan §2 decision
 * (milestones have no `position` field).
 */
function sortMilestones(milestones: Milestone[]): Milestone[] {
  return [...milestones].sort((a, b) => {
    if (a.dueDate === null && b.dueDate === null) return 0;
    if (a.dueDate === null) return 1;
    if (b.dueDate === null) return -1;
    return a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0;
  });
}

export function MilestoneTimeline({
  milestones,
  onToggle,
  onAdd,
  onDelete,
}: {
  milestones: Milestone[];
  onToggle: (id: string) => void;
  onAdd: (title: string, dueDate: string | null) => void;
  onDelete: (id: string) => void;
}) {
  const [newTitle, setNewTitle] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  // Which milestone's delete is armed — a second click on the same button
  // deletes (no undo exists), blur disarms. Same guard as the form dialogs.
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const sorted = sortMilestones(milestones);

  return (
    <div className="flex flex-col">
      {sorted.map((milestone, index) => {
        const confirming = confirmingDeleteId === milestone.id;
        return (
          <div key={milestone.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <GlassCheckbox
                checked={milestone.done}
                onCheckedChange={() => onToggle(milestone.id)}
                aria-label={`Splnený míľnik: ${milestone.title}`}
                className="size-8 sm:size-6"
              />
              {index < sorted.length - 1 && <div className="my-1 w-px flex-1 bg-white/10" />}
            </div>
            <div className="flex flex-1 items-start justify-between gap-2 pb-4">
              <div className={cn("text-sm", milestone.done ? "text-text-muted line-through" : "text-text-primary")}>
                <p>{milestone.title}</p>
                {milestone.dueDate && <p className="text-xs text-text-muted">{formatIsoDate(milestone.dueDate)}</p>}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (confirming) onDelete(milestone.id);
                  else setConfirmingDeleteId(milestone.id);
                }}
                onBlur={() => setConfirmingDeleteId(null)}
                aria-label={confirming ? `Naozaj zmazať míľnik: ${milestone.title}?` : `Zmazať míľnik: ${milestone.title}`}
                className={cn(
                  "flex h-8 shrink-0 items-center justify-center rounded-glass-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  confirming ? "px-2 text-xs font-semibold text-negative" : "w-8 text-text-disabled hover:text-negative",
                )}
              >
                {confirming ? "Zmazať?" : <X className="size-4" aria-hidden />}
              </button>
            </div>
          </div>
        );
      })}

      <form
        className="mt-1 grid grid-cols-[1fr_auto] gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (newTitle.trim().length === 0) return;
          onAdd(newTitle.trim(), newDueDate || null);
          setNewTitle("");
          setNewDueDate("");
        }}
      >
        <GlassInput
          value={newTitle}
          onChange={(event) => setNewTitle(event.target.value)}
          placeholder="Nový míľnik"
          aria-label="Nový míľnik"
          className="col-span-2"
        />
        <GlassInput
          type="date"
          value={newDueDate}
          onChange={(event) => setNewDueDate(event.target.value)}
          aria-label="Termín míľnika (nepovinný)"
        />
        <GlassButton type="submit" variant="secondary">
          <Plus className="size-4" aria-hidden />
          <span className="sr-only">Pridať míľnik</span>
        </GlassButton>
      </form>
    </div>
  );
}
