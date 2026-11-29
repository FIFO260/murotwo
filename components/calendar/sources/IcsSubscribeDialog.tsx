"use client";

import type { ReactNode } from "react";

import {
  GlassButton,
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassInput,
} from "@/components/glass";
import { connectIcs } from "@/lib/calendar/sources/actions";
import { connectIcsSchema, type ConnectIcsInput } from "@/lib/calendar/sources/schemas";
import { useFormDialog } from "@/lib/hooks/useFormDialog";

/**
 * Adds an `.ics` subscription. The link usually contains an access token,
 * so it's treated like a password: no autocomplete, never shown again in
 * full (the card shows only host + last 4 characters).
 */
export function IcsSubscribeDialog({
  trigger,
  sourceId,
}: {
  trigger: ReactNode;
  /** Reconnect: replace the link of this subscription instead of adding a new one. */
  sourceId?: string;
}) {
  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<ConnectIcsInput>({
    schema: connectIcsSchema,
    defaultValues: { url: "", sourceId, displayName: "" },
    action: connectIcs,
  });
  const fieldError = form.formState.errors.url?.message;

  return (
    <GlassDialog open={open} onOpenChange={setOpen}>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {sourceId ? "Vložiť nový odkaz na odber" : "Pridať odber .ics"}
        </GlassDialogTitle>
        <GlassDialogDescription className="mt-1 text-pretty text-sm text-text-secondary">
          Odkaz na zdieľaný kalendár, napríklad rozvrh zo školy alebo verejný kalendár z Apple
          Kalendára (Zdieľať kalendár → Verejný kalendár). Odkaz často obsahuje prístupový kľúč —
          uloží sa šifrovane a celý sa už nikde nezobrazí.
        </GlassDialogDescription>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="ics-url" className="text-sm text-text-secondary">
              Odkaz (https:// alebo webcal://)
            </label>
            <GlassInput
              id="ics-url"
              type="text"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="webcal://…"
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? "ics-url-error" : undefined}
              {...form.register("url")}
            />
            {fieldError && (
              <p id="ics-url-error" className="text-sm text-negative">
                {fieldError}
              </p>
            )}
          </div>

          {!sourceId && (
            <div className="flex flex-col gap-1">
              <label htmlFor="ics-name" className="text-sm text-text-secondary">
                Názov (nepovinné)
              </label>
              <GlassInput
                id="ics-name"
                type="text"
                maxLength={60}
                autoComplete="off"
                placeholder="napr. Rozvrh, Sviatky"
                aria-describedby="ics-name-hint"
                {...form.register("displayName")}
              />
              <p id="ics-name-hint" className="text-xs text-text-muted">
                Bez neho karta ukáže názov kalendára z odkazu. Zmeníš ho aj neskôr.
              </p>
            </div>
          )}

          {serverError && (
            <p role="alert" className="text-sm text-negative">
              {serverError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <GlassButton type="button" variant="ghost" onClick={() => setOpen(false)}>
              Zrušiť
            </GlassButton>
            <GlassButton type="submit" disabled={isPending}>
              {isPending ? "Overujem odkaz…" : sourceId ? "Uložiť odkaz" : "Pridať odber"}
            </GlassButton>
          </div>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
