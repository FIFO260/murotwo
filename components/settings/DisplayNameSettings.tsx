"use client";

import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { GlassInput } from "@/components/glass";
import { setDisplayName } from "@/lib/settings/actions";

/**
 * "Zobrazované meno" — the name in the greeting ("Dobrý večer, <meno>", F7 PUB; was hard-coded). Saves on Enter or
 * when the field loses focus, if it changed; Esc puts the saved name back. Empty = a greeting without a name.
 */
export function DisplayNameSettings({ displayName }: { displayName: string | null }) {
  const id = useId();
  const [value, setValue] = useState(displayName ?? "");
  const [saved, setSaved] = useState(displayName ?? "");
  const [pending, setPending] = useState(false);
  // Esc restores the value; a blur fired on the way out must not save what Esc cancelled.
  const cancelled = useRef(false);

  async function save() {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const next = value.trim();
    if (next === saved || pending) {
      setValue(saved);
      return;
    }
    setPending(true);
    const result = await setDisplayName(next);
    setPending(false);
    if (result.error) {
      toast.error(result.error);
      setValue(saved);
      return;
    }
    setSaved(next);
    setValue(next);
    toast.success(next ? "Meno uložené." : "Meno odstránené — pozdrav bude bez mena.");
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-text-primary">
        Zobrazované meno
      </label>
      <GlassInput
        id={id}
        value={value}
        maxLength={40}
        autoComplete="given-name"
        placeholder="Bez mena"
        disabled={pending}
        aria-describedby={`${id}-hint`}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => void save()}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            cancelled.current = true;
            setValue(saved);
            event.currentTarget.blur();
          }
        }}
        className="max-w-xs"
      />
      <p id={`${id}-hint`} className="text-sm text-text-muted">
        V pozdrave v hlavičke („Dobrý večer, …“). Prázdne = pozdrav bez mena.
      </p>
    </div>
  );
}
