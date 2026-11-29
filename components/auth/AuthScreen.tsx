import type { ReactNode } from "react";

import { GlassCard } from "@/components/glass";
import { cn } from "@/lib/utils";

/**
 * Centered card for the signed-out / half-signed-in screens (/prihlasenie/*).
 * Outside the (app) layout on purpose: no shell, no data queries — these
 * screens must work for an aal1 session that RLS lets read nothing.
 */
export function AuthScreen({
  title,
  description,
  wide,
  children,
}: {
  title: string;
  description: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-4">
      <p className="font-display text-lg font-semibold text-text-secondary">Life Dashboard</p>
      <GlassCard className={cn("w-full text-text-primary", wide ? "max-w-md" : "max-w-sm")}>
        <div className="flex flex-col gap-5">
          {/* Centered like the heading on /prihlasenie; the form below stays left-aligned. */}
          <div className="flex flex-col gap-1 text-center">
            <h1 className="font-display text-2xl font-semibold">{title}</h1>
            <div className="text-sm text-text-muted">{description}</div>
          </div>
          {children}
        </div>
      </GlassCard>
    </main>
  );
}

export function AuthScreenFallback() {
  return <p className="text-sm text-text-muted">Načítavam…</p>;
}
