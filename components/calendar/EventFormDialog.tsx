"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Controller } from "react-hook-form";

import {
  GlassButton,
  GlassCheckbox,
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { RecurrencePicker } from "@/components/recurrence/RecurrencePicker";
import { DEFAULT_OWN_EVENT_COLOR, DEFAULT_OWN_EVENT_LABEL, EVENT_COLORS, EVENT_COLOR_KEYS } from "@/lib/calendar/colors";
import { eventFormSchema, nonexistentTimeWarning, type EventFormValues } from "@/lib/calendar/events/schemas";
import { useFormDialog } from "@/lib/hooks/useFormDialog";
import { cn } from "@/lib/utils";

export type EventFormMode = "create" | "edit" | "duplicate";

/** Check-ups an appointment can belong to (F8). */
export type CheckupOption = { id: string; name: string };

/** Radix Select can't hold "" — the "no check-up" choice. */
const NO_CHECKUP = "none";

const TITLES: Record<EventFormMode, string> = {
  create: "Nová udalosť",
  edit: "Upraviť udalosť",
  duplicate: "Kópia udalosti",
};

const fieldClass = "flex flex-col gap-1";
const labelClass = "text-sm text-text-secondary";
const textareaClass =
  "rounded-glass-sm border border-white/10 bg-[var(--glass-subtle-bg)] px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black";

function FieldError({ id, message }: { id?: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm text-negative">
      {message}
    </p>
  ) : null;
}

function EventForm({
  mode,
  initialValues,
  tags,
  checkups,
  action,
  onDone,
  onCancel,
}: {
  mode: EventFormMode;
  initialValues: EventFormValues;
  tags: string[];
  checkups: CheckupOption[];
  action: (values: EventFormValues) => Promise<{ error: string | null }>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { form, onSubmit, isPending, serverError } = useFormDialog<EventFormValues>({
    schema: eventFormSchema,
    defaultValues: initialValues,
    action,
    onSuccess: onDone,
  });
  const { errors } = form.formState;
  const values = form.watch();
  const dstWarning = nonexistentTimeWarning(values);
  // A check-up appointment is one-off, in the "Zdravie" colour, and keeps no note (F8 privacy rule).
  const isCheckup = values.checkupId !== null;
  // Štítok, miesto, farba and poznámka are rarely needed at creation (A17
  // critique: the full form filled the viewport) — folded away unless set.
  const [showMore, setShowMore] = useState(
    Boolean(initialValues.tag || initialValues.location || initialValues.color || initialValues.note),
  );
  const swatchClass = cn(
    "size-8 rounded-full ring-offset-2 ring-offset-black",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
  );

  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4 text-text-primary">
      <div className={fieldClass}>
        <label htmlFor="event-title" className={labelClass}>
          Názov
        </label>
        {/* Linked, so the error is announced when focus lands back on the field (A17 audit). */}
        <GlassInput
          id="event-title"
          autoComplete="off"
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? "event-title-error" : undefined}
          {...form.register("title")}
        />
        <FieldError id="event-title-error" message={errors.title?.message} />
      </div>

      <label className="flex w-fit cursor-pointer items-center gap-2.5 text-sm text-text-secondary">
        <Controller
          control={form.control}
          name="allDay"
          render={({ field }) => (
            <GlassCheckbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
          )}
        />
        Celý deň
      </label>

      <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-3">
        <div className={fieldClass}>
          <label htmlFor="event-start-date" className={labelClass}>
            Začiatok
          </label>
          <GlassInput id="event-start-date" type="date" {...form.register("startDate")} />
        </div>
        {!values.allDay && (
          <div className={cn(fieldClass, "justify-end")}>
            <label htmlFor="event-start-time" className="sr-only">
              Čas začiatku
            </label>
            <GlassInput id="event-start-time" type="time" step={300} className="w-28" {...form.register("startTime")} />
          </div>
        )}
        <div className={fieldClass}>
          <label htmlFor="event-end-date" className={labelClass}>
            Koniec
          </label>
          <GlassInput
            id="event-end-date"
            type="date"
            aria-describedby={errors.endDate || errors.endTime ? "event-time-error" : undefined}
            {...form.register("endDate")}
          />
        </div>
        {!values.allDay && (
          <div className={cn(fieldClass, "justify-end")}>
            <label htmlFor="event-end-time" className="sr-only">
              Čas konca
            </label>
            <GlassInput
              id="event-end-time"
              type="time"
              step={300}
              className="w-28"
              aria-describedby={errors.endDate || errors.endTime ? "event-time-error" : undefined}
              {...form.register("endTime")}
            />
          </div>
        )}
      </div>
      <FieldError
        id="event-time-error"
        message={errors.endDate?.message ?? errors.endTime?.message ?? errors.startTime?.message}
      />
      {dstWarning && <p className="text-sm text-warning">{dstWarning}</p>}

      {(checkups.length > 0 || isCheckup) && (
        <div className={fieldClass}>
          <label htmlFor="event-checkup" className={labelClass}>
            Prehliadka
          </label>
          <Controller
            control={form.control}
            name="checkupId"
            render={({ field }) => (
              <GlassSelect
                value={field.value ?? NO_CHECKUP}
                onValueChange={(next) => {
                  const checkupId = next === NO_CHECKUP ? null : next;
                  field.onChange(checkupId);
                  if (checkupId) form.setValue("rrule", "");
                }}
              >
                <GlassSelectTrigger id="event-checkup">
                  <GlassSelectValue />
                </GlassSelectTrigger>
                <GlassSelectContent>
                  <GlassSelectItem value={NO_CHECKUP}>Žiadna — bežná udalosť</GlassSelectItem>
                  {checkups.map((checkup) => (
                    <GlassSelectItem key={checkup.id} value={checkup.id}>
                      {checkup.name}
                    </GlassSelectItem>
                  ))}
                </GlassSelectContent>
              </GlassSelect>
            )}
          />
          {isCheckup && (
            <p className="text-sm text-text-muted">Termín vo vrstve Zdravie — jednorazový, bez poznámky.</p>
          )}
        </div>
      )}

      {!isCheckup && (
        <div className={fieldClass}>
          <label htmlFor="event-rrule" className={labelClass}>
            Opakovanie
          </label>
          <RecurrencePicker
            control={form.control}
            name="rrule"
            triggerId="event-rrule"
            withEnd
            startDateISO={values.startDate}
          />
          <FieldError message={errors.rrule?.message} />
        </div>
      )}

      <button
        type="button"
        aria-expanded={showMore}
        aria-controls="event-more"
        onClick={() => setShowMore((open) => !open)}
        className="flex w-fit items-center gap-1 rounded-glass-sm text-sm text-text-secondary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
      >
        <ChevronDown className={cn("size-4 transition-transform", showMore && "rotate-180")} aria-hidden />
        {showMore ? "Menej možností" : "Viac možností"}
        {!showMore && (
          <span className="text-text-muted">{isCheckup ? "· štítok, miesto" : "· štítok, miesto, farba, poznámka"}</span>
        )}
      </button>

      <div id="event-more" hidden={!showMore} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={fieldClass}>
            <label htmlFor="event-tag" className={labelClass}>
              Štítok
            </label>
            <GlassInput id="event-tag" list="event-tag-options" placeholder="napr. Rozvrh" {...form.register("tag")} />
            <datalist id="event-tag-options">
              {tags.map((tag) => (
                <option key={tag} value={tag} />
              ))}
            </datalist>
            <FieldError message={errors.tag?.message} />
          </div>
          <div className={fieldClass}>
            <label htmlFor="event-location" className={labelClass}>
              Miesto
            </label>
            <GlassInput id="event-location" autoComplete="off" {...form.register("location")} />
          </div>
        </div>

        <fieldset className={fieldClass} hidden={isCheckup}>
          <legend className={cn(labelClass, "mb-1")}>Farba</legend>
          <Controller
            control={form.control}
            name="color"
            render={({ field }) => (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-label={DEFAULT_OWN_EVENT_LABEL}
                  title={DEFAULT_OWN_EVENT_LABEL}
                  aria-pressed={field.value === null}
                  onClick={() => field.onChange(null)}
                  className={cn(swatchClass, field.value === null && "ring-2 ring-white")}
                  style={{ backgroundColor: DEFAULT_OWN_EVENT_COLOR }}
                />
                {EVENT_COLOR_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={EVENT_COLORS[key].label}
                    title={EVENT_COLORS[key].label}
                    aria-pressed={field.value === key}
                    onClick={() => field.onChange(key)}
                    className={cn(swatchClass, field.value === key && "ring-2 ring-white")}
                    style={{ backgroundColor: EVENT_COLORS[key].hex }}
                  />
                ))}
              </div>
            )}
          />
        </fieldset>

        <div className={fieldClass} hidden={isCheckup}>
          <label htmlFor="event-note" className={labelClass}>
            Poznámka
          </label>
          <textarea id="event-note" rows={2} className={textareaClass} {...form.register("note")} />
        </div>
      </div>

      {serverError && <p className="text-sm text-negative">{serverError}</p>}

      <div className="flex justify-end gap-2 pt-1">
        <GlassButton type="button" variant="ghost" onClick={onCancel}>
          Zrušiť
        </GlassButton>
        <GlassButton type="submit" disabled={isPending}>
          {isPending ? "Ukladám…" : mode === "edit" ? "Uložiť" : "Vytvoriť"}
        </GlassButton>
      </div>
    </form>
  );
}

/**
 * Controlled from the calendar (slot click, popover "Upraviť"/"Duplikovať",
 * palette "Nová udalosť"); the form body remounts per opening via `formKey`
 * so each opening starts from its own initial values.
 */
export function EventFormDialog({
  open,
  onOpenChange,
  formKey,
  mode,
  initialValues,
  isRecurringSeries = false,
  tags,
  checkups = [],
  action,
  returnFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formKey: string;
  mode: EventFormMode;
  initialValues: EventFormValues;
  isRecurringSeries?: boolean;
  tags: string[];
  checkups?: CheckupOption[];
  action: (values: EventFormValues) => Promise<{ error: string | null }>;
  /** Where focus goes on close — the dialog has no Trigger for Radix to return to (A17 audit). */
  returnFocus?: () => HTMLElement | null;
}) {
  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent
        className="max-h-[90vh] max-w-lg overflow-y-auto focus:outline-none"
        onOpenAutoFocus={(event) => {
          // Radix would focus the dialog frame (first tabbable isn't mounted
          // yet); the title field is where typing starts.
          event.preventDefault();
          requestAnimationFrame(() => document.getElementById("event-title")?.focus());
        }}
        onCloseAutoFocus={(event) => {
          const target = returnFocus?.();
          if (!target) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <GlassDialogTitle className="font-display text-lg font-semibold">
          {isRecurringSeries && mode === "edit" ? "Upraviť sériu" : TITLES[mode]}
        </GlassDialogTitle>
        {isRecurringSeries && mode === "edit" && (
          <p className="mt-1 text-sm text-text-muted">Zmeny sa uložia do všetkých opakovaní.</p>
        )}
        <GlassDialogDescription className="sr-only">
          Názov, čas, opakovanie, štítok, miesto, farba a poznámka udalosti.
        </GlassDialogDescription>
        {open && (
          <EventForm
            key={formKey}
            mode={mode}
            initialValues={initialValues}
            tags={tags}
            checkups={checkups}
            action={action}
            onDone={() => onOpenChange(false)}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </GlassDialogContent>
    </GlassDialog>
  );
}
