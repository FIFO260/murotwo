"use client";

import type { ReactNode } from "react";

import { GlassTabs, GlassTabsList, GlassTabsTrigger } from "@/components/glass";
import { TASKS_VIEWS, TASKS_VIEW_COOKIE, TASKS_VIEW_LABELS, type TasksView } from "@/lib/tasks/view";

function persistTasksView(view: TasksView) {
  document.cookie = `${TASKS_VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Wraps the whole board: each view renders in a `GlassTabsContent` inside it, so every tab's `aria-controls`
 * points at a real panel (axe "aria-valid-attr-value", F7 block A — the tabs once stood alone).
 */
export function ViewTabs({
  value,
  onChange,
  children,
}: {
  value: TasksView;
  onChange: (view: TasksView) => void;
  children: ReactNode;
}) {
  return (
    <GlassTabs
      value={value}
      onValueChange={(next) => {
        onChange(next as TasksView);
        persistTasksView(next as TasksView);
      }}
    >
      {children}
    </GlassTabs>
  );
}

export function ViewSwitcher() {
  return (
    <GlassTabsList>
      {TASKS_VIEWS.map((view) => (
        <GlassTabsTrigger key={view} value={view}>
          {TASKS_VIEW_LABELS[view]}
        </GlassTabsTrigger>
      ))}
    </GlassTabsList>
  );
}
