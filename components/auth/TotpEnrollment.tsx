"use client";

import { Check, Copy, Smartphone, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { TotpCodeField } from "@/components/auth/TotpCodeField";
import { GlassButton, GlassInput } from "@/components/glass";
import { confirmTotpEnrollment, startTotpEnrollment, type TotpEnrollment as Enrollment } from "@/lib/auth/mfa/actions";
import { totpCodeSchema } from "@/lib/auth/mfa/schemas";
import { useIsPhone } from "@/lib/hooks/useIsPhone";
import { cn } from "@/lib/utils";

/** "JBSWY3DPEHPK3PXP" → "JBSW Y3DP EHPK 3PXP" — easier to compare when typing it by hand. */
function groupKey(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(" ") ?? secret;
}

const COPIED_RESET_MS = 2000;

/**
 * Adds one TOTP factor: name → QR code / link / setup key (shown exactly
 * once) → first code. The secret lives only in this component's state until
 * the factor is confirmed; cancelling or reloading drops it, and the next
 * attempt starts a fresh factor (the server removes the abandoned one).
 */
export function TotpEnrollment({
  suggestedName,
  hint,
  onEnrolled,
  onCancel,
  cancelLabel = "Zrušiť",
}: {
  suggestedName: string;
  /** Where this factor is meant to live, e.g. "aplikácia na overovanie v iPhone". */
  hint: string;
  onEnrolled: (name: string) => void;
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  const isPhone = useIsPhone();
  const [name, setName] = useState(suggestedName);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const warningRef = useRef<HTMLDivElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  // Each step change moves focus to where the work continues — never left on <body>.
  useEffect(() => {
    if (enrollment) warningRef.current?.focus();
    else nameRef.current?.focus();
  }, [enrollment]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_RESET_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const start = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsPending(true);
    try {
      const result = await startTotpEnrollment({ friendlyName: name });
      if (result.error || !result.enrollment) {
        setError(result.error ?? "Overovanie sa nepodarilo nastaviť.");
        nameRef.current?.focus();
        return;
      }
      setEnrollment(result.enrollment);
    } finally {
      setIsPending(false);
    }
  };

  const refuseCode = (message: string) => {
    setError(message);
    setCode("");
    requestAnimationFrame(() => codeRef.current?.focus());
  };

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (!enrollment) return;
    const parsed = totpCodeSchema.safeParse(code);
    if (!parsed.success) {
      refuseCode(parsed.error.issues[0]?.message ?? "Zadaj 6-miestny kód z aplikácie.");
      return;
    }
    setError(null);
    setIsPending(true);
    try {
      const result = await confirmTotpEnrollment({ factorId: enrollment.factorId, code: parsed.data });
      if (result.error) {
        refuseCode(result.error);
        return;
      }
      setEnrollment(null);
      onEnrolled(name.trim());
    } finally {
      setIsPending(false);
    }
  };

  const copyKey = async () => {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const cancelButton = onCancel && (
    <GlassButton type="button" variant="ghost" onClick={onCancel}>
      {cancelLabel}
    </GlassButton>
  );

  if (!enrollment) {
    return (
      <form onSubmit={start} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="factor-name" className="text-sm text-text-secondary">
            Názov faktora
          </label>
          <GlassInput
            ref={nameRef}
            id="factor-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            aria-describedby="factor-name-hint"
          />
          <p id="factor-name-hint" className="text-xs text-text-muted">
            Kde bude: {hint}. Názov uvidíš aj v aplikácii pri položke Life Dashboard.
          </p>
        </div>
        {error && (
          <p role="alert" className="text-sm text-negative">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <GlassButton type="submit" variant="primary" disabled={isPending}>
            {isPending ? "Pripravujem…" : "Zobraziť QR kód"}
          </GlassButton>
          {cancelButton}
        </div>
      </form>
    );
  }

  const factorName = name.trim();
  const addHereLink = (
    <a
      href={enrollment.uri}
      className={cn(
        "flex min-h-9 items-center justify-center gap-2 rounded-glass-sm px-4 py-2 text-sm font-medium",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-black",
        isPhone
          ? "bg-accent text-accent-foreground hover:opacity-90"
          : "bg-[var(--glass-strong-bg)] text-text-primary hover:opacity-80",
      )}
    >
      <Smartphone className="size-4" aria-hidden />
      Pridať do aplikácie v tomto zariadení
    </a>
  );
  const qr = (
    // White backing: the QR is dark modules on transparent — scanners need contrast.
    <div className="self-center rounded-glass-sm bg-white p-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- one-off data: URI, nothing to optimize */}
      <img src={enrollment.qrCode} alt={`QR kód pre faktor ${factorName}`} width={176} height={176} />
    </div>
  );

  return (
    <form onSubmit={confirm} className="flex flex-col gap-4">
      <div
        ref={warningRef}
        tabIndex={-1}
        role="note"
        aria-label="Upozornenie"
        className="flex gap-2 rounded-glass-sm bg-[var(--glass-strong-bg)] p-3 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        <div className="flex flex-col gap-1">
          <p>
            <strong>Faktor „{factorName}“: QR kód a kľúč uvidíš len teraz.</strong> Ani po potvrdení, ani po
            zatvorení stránky sa už nezobrazia.
          </p>
          <p className="text-text-secondary">Ak to nestihneš, daj {cancelLabel} a začni znova — nič sa nestratí.</p>
        </div>
      </div>

      {isPhone ? (
        <>
          {addHereLink}
          <p className="text-sm text-text-secondary">Na inom zariadení naskenuj QR kód:</p>
          {qr}
        </>
      ) : (
        <>
          <div className="flex flex-col gap-0.5 text-sm">
            <p className="text-text-secondary">Naskenuj QR kód, alebo nižšie vlož kľúč ručne.</p>
            <p className="text-text-muted">Kde: {hint}</p>
          </div>
          {qr}
          {addHereLink}
        </>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-sm text-text-secondary" id="setup-key-label">
          Kľúč na ručné zadanie
        </span>
        <div className="flex items-center gap-2">
          <code
            aria-labelledby="setup-key-label"
            className="min-w-0 flex-1 break-all rounded-glass-sm bg-[var(--glass-subtle-bg)] px-3 py-2 font-mono text-sm tracking-wide text-text-primary"
          >
            {groupKey(enrollment.secret)}
          </code>
          <GlassButton type="button" variant="secondary" onClick={copyKey} className="shrink-0">
            {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? "Skopírované" : "Kopírovať"}
          </GlassButton>
        </div>
        <span className="sr-only" aria-live="polite">
          {copied ? "Kľúč skopírovaný" : ""}
        </span>
      </div>

      <TotpCodeField id="enroll-code" value={code} onChange={setCode} error={error} inputRef={codeRef} />

      <div className="flex flex-wrap gap-2">
        <GlassButton type="submit" variant="primary" disabled={isPending}>
          {isPending ? "Overujem…" : "Potvrdiť"}
        </GlassButton>
        {cancelButton}
      </div>
    </form>
  );
}
