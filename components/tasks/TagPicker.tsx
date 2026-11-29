"use client";

import { useState } from "react";

import { GlassInput } from "@/components/glass";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { attachTag, detachTag } from "@/lib/tasks/actions";
import { createTag } from "@/lib/tasks/tags/actions";
import type { Tag } from "@/lib/tasks/tags/queries";
import { cn } from "@/lib/utils";

type TagPickerProps = {
  tags: Tag[];
  selectedTagIds: string[];
  /** Set only when editing an existing task — toggling then calls attachTag/detachTag directly. */
  taskId?: string;
  /** Used instead, when creating a new task that doesn't exist yet to attach tags to. */
  onChange?: (tagIds: string[]) => void;
};

export function TagPicker({ tags, selectedTagIds, taskId, onChange }: TagPickerProps) {
  const [newTagName, setNewTagName] = useState("");
  const [adding, setAdding] = useState(false);
  const { run: runAttach } = useServerAction(attachTag);
  const { run: runDetach } = useServerAction(detachTag);
  const { run: runCreateTag, isPending: isCreatingTag } = useServerAction(createTag, {
    onSuccess: () => setNewTagName(""),
  });

  function toggle(tagId: string) {
    const isSelected = selectedTagIds.includes(tagId);

    if (taskId) {
      if (isSelected) runDetach({ taskId, tagId });
      else runAttach({ taskId, tagId });
      return;
    }

    onChange?.(isSelected ? selectedTagIds.filter((id) => id !== tagId) : [...selectedTagIds, tagId]);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        {tags.map((tag) => {
          const active = selectedTagIds.includes(tag.id);
          return (
            <button
              key={tag.id}
              type="button"
              onClick={() => toggle(tag.id)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-medium",
                active ? "bg-accent text-accent-foreground" : "bg-[var(--glass-strong-bg)] text-text-secondary",
              )}
            >
              {tag.name}
            </button>
          );
        })}
      </div>

      {adding ? (
        <div className="flex items-center gap-2">
          <GlassInput
            autoFocus
            placeholder="Názov štítku"
            value={newTagName}
            onChange={(event) => setNewTagName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && newTagName.trim().length > 0) {
                // Neutral gray default, not a theme-specific accent hex — see ProjectFormDialog.tsx.
                runCreateTag({ name: newTagName.trim(), color: "#94a3b8" });
                setAdding(false);
              }
              if (event.key === "Escape") setAdding(false);
            }}
            className="h-8 w-40 text-xs"
          />
        </div>
      ) : (
        <button
          type="button"
          disabled={isCreatingTag}
          onClick={() => setAdding(true)}
          className="self-start text-[11px] text-text-muted hover:text-text-secondary"
        >
          + pridať štítok
        </button>
      )}
    </div>
  );
}
