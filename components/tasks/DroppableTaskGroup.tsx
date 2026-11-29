"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { ReactNode } from "react";

/** Shared by Zoznam's date buckets and Projekty's project groups — a droppable region wrapping a sortable list. */
export function DroppableTaskGroup({ id, taskIds, children }: { id: string; taskIds: string[]; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id });

  return (
    <div ref={setNodeRef}>
      <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </div>
  );
}
