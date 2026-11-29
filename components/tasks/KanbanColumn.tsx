"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { ReactNode } from "react";

type KanbanColumnProps = {
  id: string;
  title: string;
  count: number;
  taskIds: string[];
  suffix?: ReactNode;
  children: ReactNode;
};

export function KanbanColumn({ id, title, count, taskIds, suffix, children }: KanbanColumnProps) {
  const { setNodeRef } = useDroppable({ id });

  return (
    // data-column: lets the e2e spec assert which column a task landed in
    // after a drag, without guessing DOM structure from the heading text.
    <div
      ref={setNodeRef}
      data-column={id}
      className="min-h-[120px] rounded-glass-sm bg-[var(--glass-subtle-bg)] p-3"
    >
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
          {title}
          {suffix}
        </h3>
        <span className="text-[11px] tabular-nums text-text-muted">{count}</span>
      </div>
      <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-2">{children}</ul>
      </SortableContext>
    </div>
  );
}
