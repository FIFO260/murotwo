"use client";

import { useEffect } from "react";

import { GlassButton, GlassCard } from "@/components/glass";

/**
 * Error boundary for every signed-in page — without it a failed query showed
 * Next's default error screen outside the app shell (A17 critique). The shell
 * (sidebar, topbar) stays, so the rest of the app is still a click away.
 * Next 16 passes `retry` (re-fetches and re-renders the segment), not `reset`.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <GlassCard className="mx-auto mt-8 flex max-w-md flex-col items-start gap-3">
      <h1 className="font-display text-lg font-semibold text-text-primary">Stránku sa nepodarilo načítať</h1>
      <p className="text-sm text-text-secondary">
        Dáta sa nenačítali — najčastejšie výpadok spojenia so serverom. Skús to znova; ak to nepomôže, obnov stránku.
      </p>
      <GlassButton onClick={() => retry()}>Skúsiť znova</GlassButton>
    </GlassCard>
  );
}
