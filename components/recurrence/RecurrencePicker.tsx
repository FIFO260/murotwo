"use client";

import { Controller, type Control, type ControllerRenderProps, type FieldValues, type Path } from "react-hook-form";

import {
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import {
  defaultRecurrenceStateFor,
  parseRrule,
  serializeRrule,
  type Freq,
  type RecurrenceEnd,
  type RecurrenceState,
} from "@/lib/recurrence/picker-state";
import { cn } from "@/lib/utils";

const NEVER = "NIKDY";

const FREQ_LABELS: Record<Freq, string> = { DAILY: "Denne", WEEKLY: "Týždenne", MONTHLY: "Mesačne", YEARLY: "Ročne" };

const WEEKDAYS: { label: string; name: string; value: number }[] = [
  { label: "Po", name: "pondelok", value: 0 },
  { label: "Ut", name: "utorok", value: 1 },
  { label: "St", name: "streda", value: 2 },
  { label: "Št", name: "štvrtok", value: 3 },
  { label: "Pi", name: "piatok", value: 4 },
  { label: "So", name: "sobota", value: 5 },
  { label: "Ne", name: "nedeľa", value: 6 },
];

const MONTH_NAMES = [
  "Január",
  "Február",
  "Marec",
  "Apríl",
  "Máj",
  "Jún",
  "Júl",
  "August",
  "September",
  "Október",
  "November",
  "December",
];

const END_LABELS: Record<RecurrenceEnd["type"], string> = { never: "Nikdy", until: "Do dátumu", count: "Počet opakovaní" };

function RecurrencePickerField({
  field,
  triggerId,
  withEnd,
  startDateISO,
}: {
  field: ControllerRenderProps<FieldValues, string>;
  triggerId?: string;
  withEnd: boolean;
  startDateISO?: string;
}) {
  const state = parseRrule(field.value ?? "");

  function update(partial: Partial<RecurrenceState>) {
    field.onChange(serializeRrule({ ...(state ?? defaultRecurrenceStateFor(startDateISO)), ...partial }));
  }

  return (
    <div className="flex flex-col gap-3">
      <GlassSelect
        value={state ? state.freq : NEVER}
        onValueChange={(value) => {
          if (value === NEVER) {
            field.onChange("");
            return;
          }
          update({ freq: value as Freq });
        }}
      >
        <GlassSelectTrigger id={triggerId} className="w-36">
          <GlassSelectValue />
        </GlassSelectTrigger>
        <GlassSelectContent level="solid">
          <GlassSelectItem value={NEVER}>Nikdy</GlassSelectItem>
          {Object.entries(FREQ_LABELS).map(([value, label]) => (
            <GlassSelectItem key={value} value={value}>
              {label}
            </GlassSelectItem>
          ))}
        </GlassSelectContent>
      </GlassSelect>

      {state && (
        <>
          <div className="flex items-center gap-2">
            <span className="text-sm text-text-muted">každých</span>
            <GlassInput
              type="number"
              min={1}
              aria-label="Interval opakovania"
              className="w-16"
              value={state.interval}
              onChange={(event) => update({ interval: Math.max(1, Number(event.target.value) || 1) })}
            />
            <span className="text-sm text-text-muted">
              {state.freq === "DAILY"
                ? "dní"
                : state.freq === "WEEKLY"
                  ? "týždňov"
                  : state.freq === "MONTHLY"
                    ? "mesiacov"
                    : "rokov"}
            </span>
          </div>

          {state.freq === "WEEKLY" && (
            <div className="flex gap-1">
              {WEEKDAYS.map((day) => {
                const active = state.byweekday.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    aria-label={day.name}
                    aria-pressed={active}
                    className={cn(
                      "size-9 rounded-glass-sm text-sm",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black",
                      // glass-subtle vanished inside the dialog's glass (A17) — a plain white wash stays visible.
                      active ? "bg-accent text-accent-foreground" : "bg-white/[0.08] text-text-secondary hover:text-text-primary",
                    )}
                    onClick={() =>
                      update({
                        byweekday: active
                          ? state.byweekday.filter((value) => value !== day.value)
                          : [...state.byweekday, day.value].sort(),
                      })
                    }
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          )}

          {state.freq === "MONTHLY" && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-text-secondary">Deň mesiaca</span>
              <GlassInput
                type="number"
                min={1}
                max={31}
                aria-label="Deň mesiaca"
                className="w-20"
                value={state.bymonthday}
                onChange={(event) =>
                  update({ bymonthday: Math.min(31, Math.max(1, Number(event.target.value) || 1)) })
                }
              />
            </div>
          )}

          {state.freq === "YEARLY" && (
            <div className="flex items-center gap-2">
              <GlassSelect value={String(state.bymonth)} onValueChange={(value) => update({ bymonth: Number(value) })}>
                <GlassSelectTrigger className="w-36" aria-label="Mesiac">
                  <GlassSelectValue />
                </GlassSelectTrigger>
                <GlassSelectContent level="solid">
                  {MONTH_NAMES.map((name, index) => (
                    <GlassSelectItem key={name} value={String(index + 1)}>
                      {name}
                    </GlassSelectItem>
                  ))}
                </GlassSelectContent>
              </GlassSelect>
              <GlassInput
                type="number"
                min={1}
                max={31}
                aria-label="Deň mesiaca"
                className="w-20"
                value={state.bymonthday}
                onChange={(event) =>
                  update({ bymonthday: Math.min(31, Math.max(1, Number(event.target.value) || 1)) })
                }
              />
            </div>
          )}

          {withEnd && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-text-secondary">Ukončiť</span>
              <GlassSelect
                value={state.end.type}
                onValueChange={(value) => {
                  const type = value as RecurrenceEnd["type"];
                  update({
                    end:
                      type === "until"
                        ? { type, dateISO: endDateDefault() }
                        : type === "count"
                          ? { type, count: 10 }
                          : { type: "never" },
                  });
                }}
              >
                <GlassSelectTrigger className="w-44" aria-label="Ukončiť opakovanie">
                  <GlassSelectValue />
                </GlassSelectTrigger>
                <GlassSelectContent level="solid">
                  {(Object.keys(END_LABELS) as RecurrenceEnd["type"][]).map((type) => (
                    <GlassSelectItem key={type} value={type}>
                      {END_LABELS[type]}
                    </GlassSelectItem>
                  ))}
                </GlassSelectContent>
              </GlassSelect>
              {state.end.type === "until" && (
                <GlassInput
                  type="date"
                  aria-label="Posledný deň opakovania"
                  className="w-40"
                  value={state.end.dateISO}
                  onChange={(event) => event.target.value && update({ end: { type: "until", dateISO: event.target.value } })}
                />
              )}
              {state.end.type === "count" && (
                <GlassInput
                  type="number"
                  min={1}
                  aria-label="Počet opakovaní"
                  className="w-20"
                  value={state.end.count}
                  onChange={(event) => update({ end: { type: "count", count: Math.max(1, Number(event.target.value) || 1) } })}
                />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** A sensible first "Do dátumu": three months out (≈ a semester's remainder). */
function endDateDefault(): string {
  const date = new Date();
  date.setMonth(date.getMonth() + 3);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Frequency/interval/day picker serializing to an RRULE string, or "" for "Nikdy" — no raw text entry. */
export function RecurrencePicker<T extends FieldValues>({
  control,
  name,
  triggerId,
  withEnd = false,
  startDateISO,
}: {
  control: Control<T>;
  name: Path<T>;
  triggerId?: string;
  /** Offer "Ukončiť: nikdy / do dátumu / počet" — calendar events (timetables), not tasks. */
  withEnd?: boolean;
  /** The item's start/due date — a new rule starts on its weekday/day instead of Monday/the 1st. */
  startDateISO?: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <RecurrencePickerField
          field={field as ControllerRenderProps<FieldValues, string>}
          triggerId={triggerId}
          withEnd={withEnd}
          startDateISO={startDateISO}
        />
      )}
    />
  );
}
