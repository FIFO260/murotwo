"use client";

import {
  GlassButton,
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
  GlassInput,
} from "@/components/glass";
import { createCheckup, updateCheckup } from "@/lib/calendar/checkups/actions";
import type { CheckupView } from "@/lib/calendar/checkups/build";
import { CHECKUP_SUGGESTIONS, formatInterval } from "@/lib/calendar/checkups/format";
import { createCheckupSchema, type CreateCheckupInput } from "@/lib/calendar/checkups/schemas";
import { useFormDialog } from "@/lib/hooks/useFormDialog";
import { cn } from "@/lib/utils";

const fieldClass = "flex flex-col gap-1";
const labelClass = "text-sm text-text-secondary";

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm text-negative">
      {message}
    </p>
  ) : null;
}

function CheckupForm({
  editing,
  todayISO,
  onDone,
  onCancel,
}: {
  editing: CheckupView | null;
  todayISO: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { form, onSubmit, isPending, serverError } = useFormDialog<CreateCheckupInput>({
    schema: createCheckupSchema,
    defaultValues: editing
      ? {
          name: editing.name,
          doctor: editing.doctor ?? "",
          place: editing.place ?? "",
          intervalMonths: editing.intervalMonths,
          remindDaysBefore: editing.remindDaysBefore,
          lastVisitISO: "",
        }
      : { name: "", doctor: "", place: "", intervalMonths: 12, remindDaysBefore: 30, lastVisitISO: "" },
    action: (values) => {
      if (!editing) return createCheckup(values);
      // The last visit is only asked for at creation; later visits go through "Bol som".
      return updateCheckup({
        id: editing.id,
        values: {
          name: values.name,
          doctor: values.doctor,
          place: values.place,
          intervalMonths: values.intervalMonths,
          remindDaysBefore: values.remindDaysBefore,
        },
      });
    },
    onSuccess: onDone,
  });
  const { errors } = form.formState;
  const name = form.watch("name");

  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
      {!editing && (
        <div className="flex flex-col gap-1.5">
          <p className={labelClass} id="checkup-suggestions-label">
            Časté prehliadky
          </p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="checkup-suggestions-label">
            {CHECKUP_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion.name}
                type="button"
                aria-pressed={name === suggestion.name}
                onClick={() => {
                  form.setValue("name", suggestion.name, { shouldValidate: true });
                  form.setValue("intervalMonths", suggestion.intervalMonths, { shouldValidate: true });
                }}
                className={cn(
                  "touch-target rounded-glass-sm border border-white/10 bg-[var(--glass-subtle-bg)] px-2.5 py-1.5 text-sm text-text-secondary",
                  "hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  "aria-pressed:border-white/25 aria-pressed:bg-[var(--glass-strong-bg)] aria-pressed:text-text-primary",
                )}
              >
                {suggestion.name}
                <span className="text-text-muted"> · {formatInterval(suggestion.intervalMonths)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={fieldClass}>
        <label htmlFor="checkup-name" className={labelClass}>
          Názov
        </label>
        <GlassInput
          id="checkup-name"
          autoComplete="off"
          placeholder="napr. Zubár"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? "checkup-name-error" : undefined}
          {...form.register("name")}
        />
        <FieldError id="checkup-name-error" message={errors.name?.message} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className={fieldClass}>
          <label htmlFor="checkup-interval" className={labelClass}>
            Raz za (mesiacov)
          </label>
          <GlassInput
            id="checkup-interval"
            type="number"
            inputMode="numeric"
            min={1}
            max={120}
            aria-invalid={errors.intervalMonths ? true : undefined}
            aria-describedby={errors.intervalMonths ? "checkup-interval-error" : undefined}
            {...form.register("intervalMonths", { valueAsNumber: true })}
          />
          <FieldError id="checkup-interval-error" message={errors.intervalMonths?.message} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="checkup-remind" className={labelClass}>
            Pripomenúť (dní vopred)
          </label>
          <GlassInput
            id="checkup-remind"
            type="number"
            inputMode="numeric"
            min={0}
            max={365}
            aria-invalid={errors.remindDaysBefore ? true : undefined}
            aria-describedby={errors.remindDaysBefore ? "checkup-remind-error" : "checkup-remind-hint"}
            {...form.register("remindDaysBefore", { valueAsNumber: true })}
          />
          <p id="checkup-remind-hint" className="text-xs text-text-muted">
            Odvtedy ukáže „treba sa objednať“.
          </p>
          <FieldError id="checkup-remind-error" message={errors.remindDaysBefore?.message} />
        </div>
      </div>

      {!editing && (
        <div className={fieldClass}>
          <label htmlFor="checkup-last-visit" className={labelClass}>
            Posledná návšteva (nepovinné)
          </label>
          <GlassInput
            id="checkup-last-visit"
            type="date"
            max={todayISO}
            aria-describedby={errors.lastVisitISO ? "checkup-last-visit-error" : undefined}
            {...form.register("lastVisitISO")}
          />
          <FieldError id="checkup-last-visit-error" message={errors.lastVisitISO?.message} />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className={fieldClass}>
          <label htmlFor="checkup-doctor" className={labelClass}>
            Lekár (nepovinné)
          </label>
          <GlassInput id="checkup-doctor" autoComplete="off" {...form.register("doctor")} />
          <FieldError id="checkup-doctor-error" message={errors.doctor?.message} />
        </div>
        <div className={fieldClass}>
          <label htmlFor="checkup-place" className={labelClass}>
            Miesto (nepovinné)
          </label>
          <GlassInput id="checkup-place" autoComplete="off" {...form.register("place")} />
          <FieldError id="checkup-place-error" message={errors.place?.message} />
        </div>
      </div>

      <p className="text-xs text-text-muted">Len druh, lekár, miesto a dátumy — žiadne diagnózy ani výsledky.</p>

      {serverError && <p className="text-sm text-negative">{serverError}</p>}

      <div className="flex justify-end gap-2 pt-1">
        <GlassButton type="button" variant="ghost" onClick={onCancel}>
          Zrušiť
        </GlassButton>
        <GlassButton type="submit" disabled={isPending}>
          {isPending ? "Ukladám…" : editing ? "Uložiť" : "Pridať"}
        </GlassButton>
      </div>
    </form>
  );
}

/** "Nová prehliadka" / "Upraviť prehliadku" — controlled; the form remounts per opening via `formKey`. */
export function CheckupFormDialog({
  open,
  onOpenChange,
  formKey,
  editing,
  todayISO,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formKey: string;
  editing: CheckupView | null;
  todayISO: string;
}) {
  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent className="max-h-[90vh] max-w-lg overflow-y-auto focus:outline-none">
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {editing ? "Upraviť prehliadku" : "Nová prehliadka"}
        </GlassDialogTitle>
        <GlassDialogDescription className="sr-only">
          Názov, interval, pripomenutie, posledná návšteva, lekár a miesto prehliadky.
        </GlassDialogDescription>
        {open && (
          <CheckupForm
            key={formKey}
            editing={editing}
            todayISO={todayISO}
            onDone={() => onOpenChange(false)}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </GlassDialogContent>
    </GlassDialog>
  );
}
