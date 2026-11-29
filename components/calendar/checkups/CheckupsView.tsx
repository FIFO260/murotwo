"use client";

import { CalendarPlus, Check, History, MoreHorizontal, Pencil, Stethoscope } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ConfirmButton } from "@/components/calendar/ConfirmButton";
import { ResponsiveOverlay } from "@/components/calendar/ResponsiveOverlay";
import { EmptyState, GlassBadge, GlassButton, GlassInput } from "@/components/glass";
import { deleteCheckup, deleteVisit, logVisit, logVisitFromEvent } from "@/lib/calendar/checkups/actions";
import type { CheckupView } from "@/lib/calendar/checkups/build";
import { STATUS_BADGE, formatInterval, formatStatusDetail } from "@/lib/calendar/checkups/format";
import { calendarItemHref } from "@/lib/calendar/view";
import { formatIsoDate } from "@/lib/format";
import { useServerAction } from "@/lib/hooks/useServerAction";

/** "Bol som" from the list — a date, today by default, never in the future. */
function LogVisitOverlay({ checkup, todayISO }: { checkup: CheckupView; todayISO: string }) {
  const [open, setOpen] = useState(false);
  const [dateISO, setDateISO] = useState(todayISO);
  const { run, isPending } = useServerAction(logVisit, {
    successMessage: "Návšteva zapísaná.",
    onSuccess: () => setOpen(false),
  });
  const inputId = `visit-date-${checkup.id}`;

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setDateISO(todayISO);
      }}
      title={`Návšteva — ${checkup.name}`}
      showTitle
      align="start"
      className="flex w-72 flex-col gap-3"
      trigger={
        <GlassButton variant="secondary" className="px-3">
          <Check className="size-4" aria-hidden />
          Bol som
        </GlassButton>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void run({ checkupId: checkup.id, visitedOnISO: dateISO });
        }}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor={inputId} className="text-sm text-text-secondary">
            Kedy si bol
          </label>
          <GlassInput
            id={inputId}
            type="date"
            max={todayISO}
            value={dateISO}
            onChange={(event) => setDateISO(event.target.value)}
            required
          />
        </div>
        <GlassButton type="submit" disabled={isPending || dateISO === ""}>
          {isPending ? "Zapisujem…" : "Zapísať návštevu"}
        </GlassButton>
      </form>
    </ResponsiveOverlay>
  );
}

function MoreOverlay({ checkup, onEdit }: { checkup: CheckupView; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const { run: runDelete } = useServerAction(deleteCheckup, { successMessage: "Prehliadka zmazaná." });
  const { run: runUndo } = useServerAction(deleteVisit, { successMessage: "Návšteva vrátená." });
  const nameId = `checkup-name-${checkup.id}`;

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={setOpen}
      title={checkup.name}
      showTitle
      align="end"
      className="flex w-80 flex-col gap-3"
      trigger={
        <GlassButton variant="icon" aria-label={`Ďalšie možnosti — ${checkup.name}`}>
          <MoreHorizontal className="size-4" aria-hidden />
        </GlassButton>
      }
    >
      <div className="flex flex-col gap-1.5">
        <p className="flex items-center gap-1.5 text-xs font-medium text-text-muted">
          <History className="size-3.5" aria-hidden />
          Návštevy
        </p>
        {checkup.visits.length === 0 ? (
          <p className="text-sm text-text-secondary">Zatiaľ žiadna zapísaná.</p>
        ) : (
          <ul className="flex flex-col">
            {checkup.visits.map((visit) => (
              <li key={visit.id} className="flex items-center justify-between gap-2 text-sm text-text-secondary">
                <span className="tabular-nums">
                  {formatIsoDate(visit.visitedOnISO)}
                  {visit.eventId && <span className="text-text-muted"> · z kalendára</span>}
                </span>
                <ConfirmButton
                  label="Vrátiť"
                  confirmLabel="Naozaj vrátiť?"
                  icon={History}
                  onConfirm={() => void runUndo({ id: visit.id })}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-0.5 border-t border-white/10 pt-2">
        <GlassButton
          variant="ghost"
          className="justify-start px-2.5 py-1.5"
          onClick={() => {
            setOpen(false);
            onEdit();
          }}
        >
          <Pencil className="size-4" aria-hidden />
          Upraviť
        </GlassButton>
        <span id={nameId} className="sr-only">
          {checkup.name}
        </span>
        <ConfirmButton
          label="Zmazať prehliadku"
          confirmLabel="Naozaj zmazať aj s návštevami?"
          describedBy={nameId}
          onConfirm={() => {
            setOpen(false);
            void runDelete({ id: checkup.id });
          }}
        />
        <p className="px-2.5 text-xs text-text-muted">Objednané termíny ostanú v kalendári ako bežné udalosti.</p>
      </div>
    </ResponsiveOverlay>
  );
}

function CheckupCard({
  checkup,
  todayISO,
  onBook,
  onEdit,
}: {
  checkup: CheckupView;
  todayISO: string;
  onBook: (checkup: CheckupView) => void;
  onEdit: (checkup: CheckupView) => void;
}) {
  const badge = STATUS_BADGE[checkup.state.status];
  const { run: runConfirm, isPending: isConfirming } = useServerAction(logVisitFromEvent, {
    successMessage: "Návšteva zapísaná.",
  });
  const needsBooking = checkup.state.status === "overdue" || checkup.state.status === "soon";
  const subtitle = [checkup.doctor, checkup.place].filter(Boolean).join(" · ");
  const unconfirmed = checkup.unconfirmedAppointment;
  const next = checkup.nextAppointment;

  return (
    <li
      className="flex min-w-0 flex-col gap-3 rounded-glass-sm border border-white/10 bg-[var(--glass-subtle-bg)] p-4"
      data-checkup={checkup.name}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-display text-base font-semibold text-text-primary">{checkup.name}</h3>
          {subtitle && <p className="truncate text-sm text-text-secondary">{subtitle}</p>}
        </div>
        <GlassBadge tone={badge.tone} className="shrink-0">
          {badge.label}
        </GlassBadge>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-text-muted">Interval</dt>
        <dd className="text-text-secondary">{formatInterval(checkup.intervalMonths)}</dd>
        <dt className="text-text-muted">Posledná</dt>
        <dd className="tabular-nums text-text-secondary">
          {checkup.lastVisitISO ? formatIsoDate(checkup.lastVisitISO) : "—"}
        </dd>
        <dt className="text-text-muted">Kedy</dt>
        <dd className="tabular-nums text-text-primary">{formatStatusDetail(checkup)}</dd>
      </dl>

      <div className="flex flex-wrap items-center gap-2">
        {unconfirmed ? (
          <GlassButton disabled={isConfirming} onClick={() => void runConfirm({ eventId: unconfirmed.eventId })}>
            <Check className="size-4" aria-hidden />
            Bol som
          </GlassButton>
        ) : next ? (
          <Link
            href={calendarItemHref(`own:${next.eventId}:${next.dateISO}`, next.dateISO)}
            className="touch-target inline-flex items-center gap-2 rounded-glass-sm px-1 text-sm text-text-primary underline decoration-accent decoration-2 underline-offset-4 hover:decoration-text-primary"
          >
            Zobraziť termín
          </Link>
        ) : (
          <GlassButton variant={needsBooking ? "primary" : "secondary"} onClick={() => onBook(checkup)}>
            <CalendarPlus className="size-4" aria-hidden />
            Objednať
          </GlassButton>
        )}
        {/* Not while a future appointment is booked: it would log today. Once it starts, "Bol som" above logs it. */}
        {!unconfirmed && !next && <LogVisitOverlay checkup={checkup} todayISO={todayISO} />}
        <div className="ml-auto">
          <MoreOverlay checkup={checkup} onEdit={() => onEdit(checkup)} />
        </div>
      </div>
    </li>
  );
}

/**
 * The "Prehliadky" view of the calendar (F8): preventive check-ups, most
 * urgent first. Status is a badge with words, never colour alone.
 */
export function CheckupsView({
  checkups,
  todayISO,
  onCreate,
  onBook,
  onEdit,
}: {
  checkups: CheckupView[];
  todayISO: string;
  onCreate: () => void;
  onBook: (checkup: CheckupView) => void;
  onEdit: (checkup: CheckupView) => void;
}) {
  if (checkups.length === 0) {
    return (
      <EmptyState
        icon={Stethoscope}
        title="Zatiaľ žiadne prehliadky"
        description="Pridaj zubára, všeobecného lekára či očného — appka ukáže, kedy sa treba objednať."
        action={
          <GlassButton className="mt-2" onClick={onCreate}>
            Pridať prehliadku
          </GlassButton>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* minmax(0, 1fr): a long doctor/place line truncates instead of widening the column past the card (F8 review). */}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[repeat(2,minmax(0,1fr))]" aria-label="Prehliadky">
        {checkups.map((checkup) => (
          <CheckupCard key={checkup.id} checkup={checkup} todayISO={todayISO} onBook={onBook} onEdit={onEdit} />
        ))}
      </ul>
      <p className="text-xs text-text-muted">Len druh, lekár, miesto a dátumy — žiadne diagnózy ani výsledky.</p>
    </div>
  );
}
