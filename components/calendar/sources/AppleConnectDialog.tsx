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
import { connectApple } from "@/lib/calendar/sources/actions";
import { connectAppleSchema, type ConnectAppleInput } from "@/lib/calendar/sources/schemas";
import { useFormDialog } from "@/lib/hooks/useFormDialog";

/**
 * Apple ID + app-specific password → `connectApple`, which tries the login
 * before saving. The password goes straight into encryption on the server
 * and is never shown again; reconnecting asks for it anew.
 */
export function AppleConnectDialog({ trigger, appleId }: { trigger: ReactNode; appleId?: string }) {
  const { open, setOpen, form, onSubmit, isPending, serverError } = useFormDialog<ConnectAppleInput>({
    schema: connectAppleSchema,
    defaultValues: { appleId: appleId ?? "", appPassword: "" },
    action: connectApple,
  });
  const { errors } = form.formState;

  return (
    <GlassDialog open={open} onOpenChange={setOpen}>
      <GlassDialogTrigger asChild>{trigger}</GlassDialogTrigger>
      <GlassDialogContent>
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {appleId ? "Pripojiť Apple iCloud znova" : "Pripojiť Apple iCloud"}
        </GlassDialogTitle>
        <GlassDialogDescription className="mt-1 text-pretty text-sm text-text-secondary">
          Použi heslo pre aplikácie, nie heslo k Apple ID:{" "}
          <a
            href="https://appleid.apple.com"
            target="_blank"
            rel="noreferrer"
            className="text-text-primary underline decoration-accent decoration-2 underline-offset-4 hover:decoration-text-primary"
          >
            appleid.apple.com
          </a>{" "}
          → „Sign-In and Security“ → „App-Specific Passwords“. Kalendáre sa len čítajú; heslo sa uloží
          šifrovane, už sa nikde nezobrazí a na stránke Apple sa dá kedykoľvek zrušiť.
        </GlassDialogDescription>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor="apple-id" className="text-sm text-text-secondary">
              Apple ID
            </label>
            <GlassInput
              id="apple-id"
              type="email"
              autoComplete="email"
              autoCapitalize="off"
              spellCheck={false}
              aria-invalid={errors.appleId ? true : undefined}
              aria-describedby={errors.appleId ? "apple-id-error" : undefined}
              {...form.register("appleId")}
            />
            {errors.appleId && (
              <p id="apple-id-error" className="text-sm text-negative">
                {errors.appleId.message}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="apple-password" className="text-sm text-text-secondary">
              Heslo pre aplikácie
            </label>
            <GlassInput
              id="apple-password"
              type="password"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="xxxx-xxxx-xxxx-xxxx"
              aria-invalid={errors.appPassword ? true : undefined}
              aria-describedby={errors.appPassword ? "apple-password-error" : undefined}
              {...form.register("appPassword")}
            />
            {errors.appPassword && (
              <p id="apple-password-error" className="text-sm text-negative">
                {errors.appPassword.message}
              </p>
            )}
          </div>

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
              {isPending ? "Overujem prihlásenie…" : "Pripojiť"}
            </GlassButton>
          </div>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
