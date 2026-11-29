"use client";

import { AlertTriangle, Check, CircleCheck, CircleX, Wand2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";

import { GlassButton, GlassInput, ProgressBar } from "@/components/glass";
import { applyCustomTokens, useActiveTheme } from "@/components/providers/ActiveThemeProvider";
import { adjustForReadability, checkReadability, formatRatio, normalizeHex } from "@/lib/theme/custom-colors";
import { cn } from "@/lib/utils";

// Custom colours (the owner, 28. 11. 2026; shape approved as is). The rules live in
// lib/theme/custom-colors; setCustomColors checks them again on the server.

function ColorField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && normalizeHex(draft) === null;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-text-primary">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} — výber farby`}
          value={value}
          onChange={(event) => {
            setDraft(null);
            onChange(event.target.value);
          }}
          className="size-10 shrink-0 cursor-pointer rounded-glass-sm border border-white/15 bg-transparent p-1"
        />
        <GlassInput
          id={id}
          value={draft ?? value}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={invalid}
          aria-describedby={`${id}-hint`}
          onChange={(event) => {
            setDraft(event.target.value);
            const hex = normalizeHex(event.target.value);
            if (hex) onChange(hex);
          }}
          onBlur={() => {
            if (!invalid) setDraft(null);
          }}
          className="w-28 font-mono uppercase tabular-nums"
        />
      </div>
      <p id={`${id}-hint`} className={cn("text-sm", invalid ? "text-negative" : "text-text-muted")}>
        {invalid ? "Zadaj farbu ako #7C5CFF." : hint}
      </p>
    </div>
  );
}

/** The fifth tile in "Farby". */
export function CustomColorsTile({
  selected,
  colors,
  onClick,
}: {
  selected: boolean;
  colors: [string, string] | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "flex items-center gap-2.5 rounded-glass-sm bg-white/5 px-2.5 py-3 text-left hover:bg-white/10",
        "sm:gap-3 sm:px-3",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
        "focus-visible:ring-offset-2 focus-visible:ring-offset-black",
        selected && "bg-white/10 ring-2 ring-accent",
      )}
    >
      <span className="relative flex shrink-0" aria-hidden>
        {colors ? (
          <>
            <span className="size-6 rounded-full sm:size-7" style={{ background: colors[0] }} />
            <span
              className="-ml-2 size-6 rounded-full ring-2 ring-black/60 sm:-ml-2.5 sm:size-7"
              style={{ background: colors[1] }}
            />
          </>
        ) : (
          <span
            className="size-6 rounded-full sm:size-7"
            style={{ background: "conic-gradient(#f97316, #facc15, #34d399, #38d4f0, #7c5cff, #f472b6, #f97316)" }}
          />
        )}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-text-primary">Vlastné</span>
      {selected && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
    </button>
  );
}

/** Inline editor under the tiles: two colours, live preview on the whole page, readability checks. */
export function CustomColorsPanel({
  initial,
  onSave,
  onCancel,
}: {
  initial: [string, string];
  /** Resolves with the server's error, or null once saved. */
  onSave: (colors: [string, string]) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [primary, setPrimary] = useState(initial[0]);
  const [secondary, setSecondary] = useState(initial[1]);
  const checks = checkReadability(primary, secondary);
  const readable = checks.every((check) => check.passes);
  const fixed = readable ? null : adjustForReadability(primary, secondary);
  const reasonId = useId();

  // Live preview: the whole page takes the pair while the panel is open.
  const { setPreviewing } = useActiveTheme();
  const [isSaving, setIsSaving] = useState(false);

  // While open, the panel owns the page's colours; the provider takes them back on close.
  useEffect(() => {
    setPreviewing(true);
    return () => setPreviewing(false);
  }, [setPreviewing]);
  useEffect(() => applyCustomTokens(primary, secondary), [primary, secondary]);

  return (
    <div className="flex flex-col gap-5 rounded-glass-sm bg-white/5 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <ColorField
          label="Hlavná farba"
          hint="Tlačidlá, vybrané položky, rámik fokusu, prvý graf."
          value={primary}
          onChange={setPrimary}
        />
        <ColorField
          label="Druhá farba"
          hint="Druhý graf a farebné bodky."
          value={secondary}
          onChange={setSecondary}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-glass-sm bg-[var(--glass-bg)] p-4" aria-label="Náhľad">
        <div className="flex flex-wrap items-center gap-2">
          <GlassButton type="button" tabIndex={-1}>
            Uložiť transakciu
          </GlassButton>
          <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-text-primary">
            Vybrané
          </span>
          <span className="flex items-center gap-1.5 text-xs text-text-secondary">
            <span className="size-2.5 rounded-full bg-[var(--chart-1)]" aria-hidden />
            Príjmy
            <span className="ml-2 size-2.5 rounded-full bg-[var(--chart-2)]" aria-hidden />
            Výdavky
          </span>
        </div>
        <ProgressBar value={64} label="Náhľad postupu" />
      </div>

      <ul className="flex flex-col gap-1.5" aria-label="Čitateľnosť">
        {checks.map((check) => (
          <li key={check.id} className="flex items-start gap-2 text-sm">
            {check.passes ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
            ) : (
              <CircleX className="mt-0.5 size-4 shrink-0 text-negative" aria-hidden />
            )}
            <span className="min-w-0 flex-1 text-text-primary">{check.label}</span>
            <span className={cn("shrink-0 tabular-nums", check.passes ? "text-text-muted" : "text-negative")}>
              {formatRatio(check.ratio)} : 1
              <span className="sr-only">{check.passes ? ", v poriadku" : `, treba aspoň ${check.required} : 1`}</span>
            </span>
          </li>
        ))}
      </ul>

      {fixed && (
        <div
          className={cn(
            "flex flex-col gap-3 rounded-glass-sm bg-warning/10 p-3",
            "sm:flex-row sm:items-center sm:justify-between",
          )}
        >
          <p id={reasonId} className="flex items-start gap-2 text-sm text-warning">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            Takto by sa časť appky zle čítala. Uložiť sa to nedá — uprav farby alebo ich nechaj upraviť.
          </p>
          <GlassButton
            type="button"
            variant="secondary"
            className="shrink-0"
            onClick={() => {
              setPrimary(fixed.primary);
              setSecondary(fixed.secondary);
              toast(`Upravené: ${fixed.primary.toUpperCase()} a ${fixed.secondary.toUpperCase()}.`);
            }}
          >
            <Wand2 className="size-4" aria-hidden />
            Upraviť pre čitateľnosť
          </GlassButton>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <GlassButton type="button" variant="ghost" onClick={onCancel}>
          Zrušiť
        </GlassButton>
        <GlassButton
          type="button"
          disabled={!readable || isSaving}
          aria-describedby={readable ? undefined : reasonId}
          onClick={async () => {
            setIsSaving(true);
            const error = await onSave([primary, secondary]);
            if (error) {
              toast.error(error);
              setIsSaving(false);
            }
          }}
        >
          {isSaving ? "Ukladám…" : "Uložiť farby"}
        </GlassButton>
      </div>
    </div>
  );
}
