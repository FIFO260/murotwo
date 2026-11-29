"use client";

import { useEffect } from "react";
import { Controller, type Control, type ControllerRenderProps, type FieldValues, type Path } from "react-hook-form";
import { RRule } from "rrule";

import {
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { cn } from "@/lib/utils";

type Freq = "WEEKLY" | "MONTHLY" | "YEARLY";

const FREQ_LABELS: Record<Freq, string> = { WEEKLY: "Týždenne", MONTHLY: "Mesačne", YEARLY: "Ročne" };
const FREQ_VALUES: Record<Freq, number> = { YEARLY: RRule.YEARLY, MONTHLY: RRule.MONTHLY, WEEKLY: RRule.WEEKLY };
const FREQ_FROM_VALUE: Record<number, Freq> = {
  [RRule.YEARLY]: "YEARLY",
  [RRule.MONTHLY]: "MONTHLY",
  [RRule.WEEKLY]: "WEEKLY",
};

const WEEKDAYS: { label: string; value: number }[] = [
  { label: "Po", value: 0 },
  { label: "Ut", value: 1 },
  { label: "St", value: 2 },
  { label: "Št", value: 3 },
  { label: "Pi", value: 4 },
  { label: "So", value: 5 },
  { label: "Ne", value: 6 },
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

type RecurrenceState = {
  freq: Freq;
  interval: number;
  byweekday: number[];
  bymonthday: number;
  bymonth: number;
};

const DEFAULT_STATE: RecurrenceState = { freq: "MONTHLY", interval: 1, byweekday: [0], bymonthday: 1, bymonth: 1 };

function parseRrule(rrule: string): RecurrenceState {
  if (!rrule) return DEFAULT_STATE;
  try {
    const parsed = RRule.fromString(rrule).origOptions;
    const freq = FREQ_FROM_VALUE[parsed.freq as number] ?? "MONTHLY";
    const byweekdayRaw = Array.isArray(parsed.byweekday)
      ? parsed.byweekday
      : parsed.byweekday
        ? [parsed.byweekday]
        : [];
    const weekdayCodes = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
    const byweekday = byweekdayRaw.map((day) => {
      if (typeof day === "number") return day;
      if (typeof day === "string") return Math.max(0, weekdayCodes.indexOf(day));
      return day.weekday;
    });

    return {
      freq,
      interval: parsed.interval ?? 1,
      byweekday: byweekday.length > 0 ? byweekday : [0],
      bymonthday: typeof parsed.bymonthday === "number" ? parsed.bymonthday : 1,
      bymonth: typeof parsed.bymonth === "number" ? parsed.bymonth : 1,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function serializeRrule(state: RecurrenceState): string {
  const options: ConstructorParameters<typeof RRule>[0] = {
    freq: FREQ_VALUES[state.freq],
    interval: state.interval,
  };
  if (state.freq === "WEEKLY") options.byweekday = state.byweekday.length > 0 ? state.byweekday : [0];
  if (state.freq === "MONTHLY") options.bymonthday = state.bymonthday;
  if (state.freq === "YEARLY") {
    options.bymonth = state.bymonth;
    options.bymonthday = state.bymonthday;
  }
  return new RRule(options).toString().replace(/^RRULE:/, "");
}

function RecurrencePickerField({ field }: { field: ControllerRenderProps<FieldValues, string> }) {
  const state = parseRrule(field.value ?? "");

  // Seed a concrete default rrule once if the field starts empty, so
  // submitting without touching any control still sends a valid RRULE
  // string rather than "".
  useEffect(() => {
    if (!field.value) field.onChange(serializeRrule(DEFAULT_STATE));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount only
  }, []);

  function update(partial: Partial<RecurrenceState>) {
    field.onChange(serializeRrule({ ...state, ...partial }));
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <GlassSelect value={state.freq} onValueChange={(value) => update({ freq: value as Freq })}>
          <GlassSelectTrigger className="w-32">
            <GlassSelectValue />
          </GlassSelectTrigger>
          <GlassSelectContent>
            {Object.entries(FREQ_LABELS).map(([value, label]) => (
              <GlassSelectItem key={value} value={value}>
                {label}
              </GlassSelectItem>
            ))}
          </GlassSelectContent>
        </GlassSelect>
        <span className="text-sm text-text-muted">každých</span>
        <GlassInput
          type="number"
          min={1}
          className="w-16"
          value={state.interval}
          onChange={(event) => update({ interval: Math.max(1, Number(event.target.value) || 1) })}
        />
        <span className="text-sm text-text-muted">
          {state.freq === "WEEKLY" ? "týždňov" : state.freq === "MONTHLY" ? "mesiacov" : "rokov"}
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
                className={cn(
                  "size-9 rounded-glass-sm text-sm",
                  active ? "bg-accent text-accent-foreground" : "bg-[var(--glass-subtle-bg)] text-text-secondary",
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
            <GlassSelectTrigger className="w-36">
              <GlassSelectValue />
            </GlassSelectTrigger>
            <GlassSelectContent>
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
            className="w-20"
            value={state.bymonthday}
            onChange={(event) =>
              update({ bymonthday: Math.min(31, Math.max(1, Number(event.target.value) || 1)) })
            }
          />
        </div>
      )}
    </div>
  );
}

/** Frequency/interval/day picker that serializes to an RFC 5545 RRULE string — no raw text entry. */
export function RecurrencePicker<T extends FieldValues>({ control, name }: { control: Control<T>; name: Path<T> }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => <RecurrencePickerField field={field as ControllerRenderProps<FieldValues, string>} />}
    />
  );
}
