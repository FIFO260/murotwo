"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import { useQuickEntry } from "@/components/finance/quick-entry/QuickEntryProvider";

/**
 * What the "+" does (the phone's floating button and the desktop header's): it follows the page — a new task on
 * Úlohy, an event on Kalendár, a habit or a goal on theirs — and is a new transaction everywhere else (the owner, F7
 * block A: on Úlohy two pluses did different things). Quick entry itself stays on ⌘⇧E anywhere.
 */
type CreateAction = { label: string; run: () => void };

type CreateActionContextValue = {
  pageAction: CreateAction | null;
  setPageAction: React.Dispatch<React.SetStateAction<CreateAction | null>>;
};

const CreateActionContext = createContext<CreateActionContextValue | null>(null);

export function CreateActionProvider({ children }: { children: ReactNode }) {
  const [pageAction, setPageAction] = useState<CreateAction | null>(null);
  return <CreateActionContext value={{ pageAction, setPageAction }}>{children}</CreateActionContext>;
}

function useCreateActionContext() {
  const context = useContext(CreateActionContext);
  if (!context) throw new Error("CreateActionProvider is missing");
  return context;
}

/** A page's own "+": registered while the page is mounted. `run` may change every render — the latest one runs. */
export function useRegisterCreateAction(label: string, run: () => void) {
  const { setPageAction } = useCreateActionContext();
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const action = { label, run: () => latest.current() };
    setPageAction(action);
    // Only clear what this page set — the next page may already have registered its own.
    return () => setPageAction((current) => (current === action ? null : current));
  }, [label, setPageAction]);
}

/** The "+" for the current page: its own action, or a new transaction (quick entry). */
export function useCreateAction(): CreateAction {
  const { pageAction } = useCreateActionContext();
  const { openQuickEntry } = useQuickEntry();
  return pageAction ?? { label: "Nová transakcia", run: () => openQuickEntry() };
}
