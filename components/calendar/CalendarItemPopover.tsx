"use client";

import { CalendarSync, Check, Copy, ExternalLink, History, MapPin, Pencil, Repeat, Stethoscope } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { ConfirmButton } from "@/components/calendar/ConfirmButton";
import { ResponsiveOverlay } from "@/components/calendar/ResponsiveOverlay";
import { GlassBadge, GlassButton, GlassCheckbox, GlassTooltip } from "@/components/glass";
import { dotStyle } from "@/components/calendar/itemStyle";
import type { CalendarActions } from "@/components/calendar/types";
import type { CalendarItem } from "@/lib/calendar/calc/items";
import { coveredDays } from "@/lib/calendar/calc/segments";
import { CHECKUPS_HREF } from "@/lib/calendar/view";
import { formatLongDay, formatTimeRange } from "@/lib/calendar/format";
import { cn } from "@/lib/utils";

function providerLabel(url: string | null): string {
  if (!url) return "Otvoriť v zdroji";
  if (url.includes("notion.so")) return "Otvoriť v Notione";
  if (url.includes("google.com")) return "Otvoriť v Google Kalendári";
  return "Otvoriť v zdroji";
}

/** Has the appointment begun? "Bol som" is offered only from then on (F8 decision 2). */
function hasStarted(item: CalendarItem): boolean {
  if (!item.allDay) return Date.parse(item.startAt!) <= Date.now();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bratislava" }).format(new Date());
  return item.startDate! <= today;
}

/** A check-up appointment's own block: which check-up, and "Bol som" / "Navštívené" + "Vrátiť". */
function CheckupBlock({ item, actions, onDone }: { item: CalendarItem; actions: CalendarActions; onDone: () => void }) {
  const checkup = actions.checkups?.find((candidate) => candidate.id === item.checkupId);
  if (!checkup || !item.eventId) return null;
  const visit = checkup.visits.find((candidate) => candidate.eventId === item.eventId);
  const started = hasStarted(item);

  return (
    <div className="flex flex-col gap-2 rounded-glass-sm border border-white/10 px-3 py-2.5">
      <p className="flex items-center gap-2 text-sm text-text-secondary">
        <Stethoscope className="size-4 shrink-0 text-text-muted" aria-hidden />
        <span className="min-w-0 flex-1 text-pretty">Prehliadka: {checkup.name}</span>
        <Link
          href={CHECKUPS_HREF}
          className="shrink-0 text-text-primary underline decoration-accent decoration-2 underline-offset-4 hover:decoration-text-primary"
        >
          Prehliadky
        </Link>
      </p>
      {visit ? (
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm text-positive">
            <Check className="size-4" aria-hidden />
            Navštívené
          </p>
          <ConfirmButton
            label="Vrátiť"
            confirmLabel="Naozaj vrátiť?"
            icon={History}
            onConfirm={() => {
              onDone();
              actions.onUndoVisit?.(visit.id);
            }}
          />
        </div>
      ) : started ? (
        <GlassButton
          onClick={() => {
            onDone();
            actions.onLogVisitFromEvent?.(item.eventId!);
          }}
        >
          <Check className="size-4" aria-hidden />
          Bol som
        </GlassButton>
      ) : (
        <p className="text-sm text-text-muted">„Bol som“ zapíšeš od začiatku termínu.</p>
      )}
    </div>
  );
}

function whenLine(item: CalendarItem): string {
  const [first, last] = coveredDays(item);
  if (first === last) return `${formatLongDay(first)} · ${formatTimeRange(item)}`;
  return `${formatLongDay(first)} – ${formatLongDay(last)}${item.allDay ? "" : ` · ${formatTimeRange(item)}`}`;
}

export function CalendarItemPopover({
  item,
  actions,
  tooltip,
  children,
}: {
  item: CalendarItem;
  actions: CalendarActions;
  /** Full label on hover for items whose title may be truncated. */
  tooltip?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(() => actions.highlightedItemId === item.id);
  const close = () => setOpen(false);

  useEffect(() => {
    if (actions.highlightedItemId !== item.id) return;
    document
      .querySelector(`[data-calendar-item="${CSS.escape(item.id)}"]`)
      ?.scrollIntoView({ block: "center", behavior: "instant" });
    // Only on arrival — the id stays the same while the page lives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <ResponsiveOverlay
      open={open}
      onOpenChange={setOpen}
      title={item.title}
      className="flex w-80 flex-col gap-3"
      trigger={tooltip && !open ? <GlassTooltip content={tooltip}>{children}</GlassTooltip> : children}
    >
      <div className="flex items-start gap-2.5 pr-1">
        <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={dotStyle(item.color)} aria-hidden />
        <div className="min-w-0">
          <p className={cn("font-medium text-text-primary", item.taskDone && "line-through decoration-text-muted")}>
            {item.title}
          </p>
          <p className="text-sm tabular-nums text-text-secondary">{whenLine(item)}</p>
        </div>
      </div>

      <dl className="flex flex-col gap-1.5 text-sm text-text-secondary">
        {item.isRecurring && (
          <div className="flex items-center gap-2">
            <Repeat className="size-4 shrink-0 text-text-muted" aria-hidden />
            <dt className="sr-only">Opakovanie</dt>
            <dd>{item.recurrenceLabel ?? "Opakovaná udalosť"}</dd>
          </div>
        )}
        {item.location && (
          <div className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0 text-text-muted" aria-hidden />
            <dt className="sr-only">Miesto</dt>
            <dd className="truncate">{item.location}</dd>
          </div>
        )}
        <div className="flex items-center gap-2">
          <CalendarSync className="size-4 shrink-0 text-text-muted" aria-hidden />
          <dt className="sr-only">Zdroj</dt>
          <dd className="flex flex-wrap items-center gap-1.5">
            {item.sourceLabel}
            {item.tag && <GlassBadge>{item.tag}</GlassBadge>}
          </dd>
        </div>
      </dl>

      {item.note && <p className="whitespace-pre-line text-sm text-text-secondary">{item.note}</p>}

      {item.checkupId && <CheckupBlock item={item} actions={actions} onDone={close} />}

      {item.kind === "own" && item.eventId && (
        <div className="flex flex-col gap-0.5 pt-1">
          <GlassButton
            variant="ghost"
            className="justify-start px-2.5 py-1.5"
            onClick={() => {
              close();
              actions.onEditEvent(item.eventId!);
            }}
          >
            <Pencil className="size-4" aria-hidden />
            {item.isRecurring ? "Upraviť celú sériu" : "Upraviť"}
          </GlassButton>
          <GlassButton
            variant="ghost"
            className="justify-start px-2.5 py-1.5"
            onClick={() => {
              close();
              actions.onDuplicateEvent(item.eventId!);
            }}
          >
            <Copy className="size-4" aria-hidden />
            Duplikovať
          </GlassButton>
          {item.isRecurring && (
            <ConfirmButton
              label="Zmazať tento výskyt"
              confirmLabel="Naozaj zmazať tento výskyt?"
              onConfirm={() => {
                close();
                actions.onDeleteOccurrence(item.eventId!, item.occurrenceDateISO!);
              }}
            />
          )}
          <ConfirmButton
            label={item.isRecurring ? "Zmazať celú sériu" : "Zmazať"}
            confirmLabel={item.isRecurring ? "Naozaj zmazať celú sériu?" : "Naozaj zmazať?"}
            onConfirm={() => {
              close();
              actions.onDeleteSeries(item.eventId!);
            }}
          />
        </div>
      )}

      {item.kind === "task" && item.taskId && (
        <div className="flex items-center justify-between gap-3 pt-1">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-text-secondary">
            <GlassCheckbox
              checked={item.taskDone}
              onCheckedChange={(checked) => actions.onToggleTask(item.taskId!, checked === true)}
            />
            Hotovo
          </label>
          <Link href="/ulohy" className="text-sm text-text-primary underline decoration-accent decoration-2 underline-offset-4 hover:decoration-text-primary">
            Otvoriť v Úlohách
          </Link>
        </div>
      )}

      {item.kind === "external" && item.url && (
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer noopener"
          className="flex items-center gap-2 pt-1 text-sm text-text-primary underline decoration-accent decoration-2 underline-offset-4 hover:decoration-text-primary"
        >
          <ExternalLink className="size-4" aria-hidden />
          {providerLabel(item.url)}
        </a>
      )}

    </ResponsiveOverlay>
  );
}
