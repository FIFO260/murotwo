"use client";

import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";

import { GlassInput } from "@/components/glass";
import { parseEurInputToCents } from "@/lib/money";

type MoneyInputProps<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  id?: string;
  placeholder?: string;
};

/**
 * Bridges a plain text GlassInput to a cents-valued RHF field — the schema
 * stores `number` cents, but the person types a decimal-comma euro amount
 * ("12,50"), so this can't go through `register` directly. Shared across
 * every finance form that takes a money amount.
 */
export function MoneyInput<T extends FieldValues>({
  control,
  name,
  id,
  placeholder = "0,00",
}: MoneyInputProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <GlassInput
          id={id}
          inputMode="decimal"
          placeholder={placeholder}
          defaultValue={
            typeof field.value === "number" && Number.isFinite(field.value)
              ? (field.value / 100).toFixed(2).replace(".", ",")
              : ""
          }
          onChange={(event) => {
            const parsed = parseEurInputToCents(event.target.value);
            field.onChange(parsed ?? NaN);
          }}
        />
      )}
    />
  );
}
