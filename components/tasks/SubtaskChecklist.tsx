"use client";

import { X } from "lucide-react";
import { useState } from "react";

import { GlassCheckbox, GlassInput } from "@/components/glass";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { createSubtask, deleteSubtask, toggleSubtask } from "@/lib/tasks/actions";
import type { Task } from "@/lib/tasks/queries";
import { cn } from "@/lib/utils";

type Subtask = Pick<Task, "id" | "title" | "status">;

export function SubtaskChecklist({ parentId, subtasks }: { parentId: string; subtasks: Subtask[] }) {
  const [newTitle, setNewTitle] = useState("");
  const { run: runToggle } = useServerAction(toggleSubtask);
  const { run: runDelete } = useServerAction(deleteSubtask);
  const { run: runCreate, isPending: isCreating } = useServerAction(createSubtask, {
    onSuccess: () => setNewTitle(""),
  });

  const done = subtasks.filter((subtask) => subtask.status === "done").length;

  function addSubtask() {
    if (newTitle.trim().length === 0) return;
    runCreate({ parentId, title: newTitle.trim() });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11.5px] font-semibold uppercase tracking-wide text-text-muted">
        Podúlohy ({done}/{subtasks.length})
      </p>

      <div className="flex flex-col gap-1.5">
        {subtasks.map((subtask) => (
          <div key={subtask.id} className="flex items-center gap-2">
            <GlassCheckbox
              checked={subtask.status === "done"}
              aria-label={`Podúloha: ${subtask.title}`}
              onCheckedChange={() => runToggle({ id: subtask.id })}
            />
            <span
              className={cn(
                "flex-1 truncate text-sm",
                subtask.status === "done" ? "text-text-muted line-through" : "text-text-secondary",
              )}
            >
              {subtask.title}
            </span>
            <button
              type="button"
              onClick={() => runDelete({ id: subtask.id })}
              className="text-text-disabled hover:text-negative"
            >
              <X className="size-3.5" />
              <span className="sr-only">Zmazať podúlohu</span>
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <GlassInput
          placeholder="+ pridať podúlohu"
          value={newTitle}
          disabled={isCreating}
          onChange={(event) => setNewTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") addSubtask();
          }}
          className="h-8 text-xs"
        />
      </div>
    </div>
  );
}
