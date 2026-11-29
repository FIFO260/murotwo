import type { Ref } from "react";

import { GlassInput } from "@/components/glass";

/** The 6-digit code input: numeric keypad, one-time-code autofill (iOS/macOS offer codes from Passwords). */
export function TotpCodeField({
  id,
  value,
  onChange,
  error,
  autoFocus,
  inputRef,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  autoFocus?: boolean;
  /** For putting focus back after a refused code — keeps the phone keyboard open. */
  inputRef?: Ref<HTMLInputElement>;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm text-text-secondary">
        Kód z aplikácie
      </label>
      <GlassInput
        ref={inputRef}
        id={id}
        name="code"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        placeholder="6 číslic"
        autoFocus={autoFocus}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="font-mono text-lg tracking-[0.3em] tabular-nums placeholder:font-sans placeholder:text-sm placeholder:tracking-normal"
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm text-negative">
          {error}
        </p>
      )}
    </div>
  );
}
