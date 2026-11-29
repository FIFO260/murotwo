"use client";

import { Pencil, RefreshCw, Unplug } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { ConfirmButton } from "@/components/calendar/ConfirmButton";
import { dotStyle } from "@/components/calendar/itemStyle";
import {
  GlassBadge,
  GlassButton,
  GlassCheckbox,
  GlassInput,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
} from "@/components/glass";
import { EVENT_COLOR_KEYS, EVENT_COLORS } from "@/lib/calendar/colors";
import { formatSyncedAgo } from "@/lib/calendar/format";
import {
  disconnectSource,
  renameSource,
  setSourceEnabled,
  syncSource,
  updateSourceCalendar,
} from "@/lib/calendar/sources/actions";
import type { CalendarSourceCalendarView, CalendarSourceView } from "@/lib/calendar/sources/types";
import { useServerAction } from "@/lib/hooks/useServerAction";
import { PROVIDER_META, sourceTitle } from "@/lib/calendar/sources/title";
import { cn } from "@/lib/utils";

export { PROVIDER_META, sourceTitle };

function sourceSubtitle(source: CalendarSourceView): string | null {
  if (source.provider === "ics") {
    // Never synced: the masked link is already the title.
    return source.calendars.length > 0 && source.accountLabel ? `Odber .ics · ${source.accountLabel}` : "Odber .ics";
  }
  return source.accountLabel;
}


const STATUS: Record<CalendarSourceView["status"], { label: string; tone: "positive" | "negative" | "warning" }> = {
  connected: { label: "Pripojené", tone: "positive" },
  error: { label: "Chyba", tone: "negative" },
  reauth_required: { label: "Treba znova pripojiť", tone: "warning" },
};

/** Select value standing for "no own colour" (Radix Select can't use an empty string). */
const PROVIDER_COLOR = "zdroj";

function CalendarRow({ calendar, disabled }: { calendar: CalendarSourceCalendarView; disabled: boolean }) {
  // Optimistic until the revalidated props arrive (switching on also fetches the calendar's events).
  const [enabled, setEnabled] = useState(calendar.enabled);
  const [syncedEnabled, setSyncedEnabled] = useState(calendar.enabled);
  if (syncedEnabled !== calendar.enabled) {
    setSyncedEnabled(calendar.enabled);
    setEnabled(calendar.enabled);
  }

  function toggle(next: boolean) {
    setEnabled(next);
    void updateSourceCalendar({ id: calendar.id, enabled: next }).then((result) => {
      if (!result.error) return;
      toast.error(result.error);
      setEnabled(calendar.enabled);
    });
  }

  function setColor(value: string) {
    const color = value === PROVIDER_COLOR ? null : (value as (typeof EVENT_COLOR_KEYS)[number]);
    void updateSourceCalendar({ id: calendar.id, color }).then((result) => {
      if (result.error) toast.error(result.error);
    });
  }

  return (
    <li className="flex items-center gap-3 rounded-glass-sm px-2 py-1.5 hover:bg-white/[0.04]">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm text-text-primary">
        <GlassCheckbox checked={enabled} disabled={disabled} onCheckedChange={(value) => toggle(value === true)} />
        <span className="size-2 shrink-0 rounded-full" style={dotStyle(calendar.color)} aria-hidden />
        <span className="truncate">{calendar.name}</span>
      </label>
      <GlassSelect value={calendar.colorKey ?? PROVIDER_COLOR} onValueChange={setColor} disabled={disabled}>
        <GlassSelectTrigger className="h-8 w-36 shrink-0 text-xs" aria-label={`Farba kalendára ${calendar.name}`}>
          <GlassSelectValue />
        </GlassSelectTrigger>
        <GlassSelectContent level="solid">
          <GlassSelectItem value={PROVIDER_COLOR}>Farba zo zdroja</GlassSelectItem>
          {EVENT_COLOR_KEYS.map((key) => (
            <GlassSelectItem key={key} value={key}>
              <span className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={dotStyle(EVENT_COLORS[key].hex)} aria-hidden />
                {EVENT_COLORS[key].label}
              </span>
            </GlassSelectItem>
          ))}
        </GlassSelectContent>
      </GlassSelect>
    </li>
  );
}

/**
 * One connected source on /kalendar/zdroje: status and last sync, manual
 * sync, on/off, disconnect, and its calendars with on/off + colour. Errors
 * shown here are the sanitized messages stored by the sync engine.
 */
export function SourceCard({
  source,
  nowISO,
  reconnect,
}: {
  source: CalendarSourceView;
  nowISO: string;
  /** Provider-specific "Pripojiť znova" control, shown first among the actions. */
  reconnect?: ReactNode;
}) {
  const title = sourceTitle(source);
  const subtitle = sourceSubtitle(source);
  const titleId = useId();
  const needsReconnect = source.status === "reauth_required";
  const status = STATUS[source.status];
  const { run: runSync, isPending: isSyncing } = useServerAction(syncSource, {
    successMessage: "Zdroj synchronizovaný.",
  });
  const { run: runDisconnect, isPending: isDisconnecting } = useServerAction(disconnectSource, {
    successMessage: "Zdroj odpojený.",
  });
  const { run: runSetEnabled, isPending: isToggling } = useServerAction(setSourceEnabled);
  const { run: runRename } = useServerAction(renameSource);
  // Own name (F7 block L): the title turns into a field; Enter saves, Esc cancels, empty = the feed's name.
  const [renaming, setRenaming] = useState<string | null>(null);
  // Esc unmounts the field; a blur fired on the way out must not save what Esc cancelled.
  const cancelled = useRef(false);
  const commitRename = () => {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    if (renaming === null) return;
    const next = renaming.trim();
    setRenaming(null);
    if (next !== (source.displayName ?? "")) void runRename({ id: source.id, displayName: next });
  };

  return (
    <li
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 flex-col">
          {/* Stays in the tree while renaming (only hidden): the card and its buttons are labelled by it. */}
          <h3 id={titleId} className={cn("font-medium text-text-primary", renaming !== null && "sr-only")}>
            {title}
          </h3>
          {renaming !== null && (
            <GlassInput
              autoFocus
              aria-label={`Názov pre ${title}`}
              value={renaming}
              maxLength={60}
              placeholder={source.calendars[0]?.name ?? "Názov"}
              onChange={(event) => setRenaming(event.target.value)}
              onBlur={commitRename}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "Escape") {
                  cancelled.current = true;
                  setRenaming(null);
                }
              }}
              className="w-full max-w-xs py-1.5"
            />
          )}
          {subtitle && <span className="truncate text-sm text-text-secondary">{subtitle}</span>}
        </div>
        <GlassBadge tone={status.tone}>{status.label}</GlassBadge>
      </div>

      <p className="text-sm text-text-secondary">
        {source.lastSyncedAt ? (
          <>
            Synchronizované: <span className="tabular-nums">{formatSyncedAgo(source.lastSyncedAt, nowISO)}</span>
          </>
        ) : (
          "Ešte nesynchronizované"
        )}
      </p>
      {source.status !== "connected" && source.lastError && (
        <p className={cn("text-sm", source.status === "error" ? "text-negative" : "text-warning")}>
          {source.lastError}
        </p>
      )}

      <label className="flex w-fit cursor-pointer items-center gap-3 text-sm text-text-primary">
        <GlassCheckbox
          checked={source.enabled}
          disabled={isToggling}
          aria-describedby={titleId}
          onCheckedChange={(value) => void runSetEnabled({ id: source.id, enabled: value === true })}
        />
        Zobrazovať a synchronizovať tento zdroj
      </label>

      {source.calendars.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium text-text-muted">Kalendáre</p>
          <ul className="flex flex-col">
            {source.calendars.map((calendar) => (
              <CalendarRow key={calendar.id} calendar={calendar} disabled={!source.enabled} />
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {reconnect}
        <GlassButton
          variant="secondary"
          className="px-3"
          // Pointless while the credentials are rejected — reconnecting is the way out.
          disabled={isSyncing || !source.enabled || needsReconnect}
          aria-describedby={titleId}
          onClick={() => void runSync({ id: source.id })}
        >
          <RefreshCw className={cn("size-4", isSyncing && "motion-safe:animate-spin")} aria-hidden />
          Synchronizovať
        </GlassButton>
        {source.provider === "ics" && renaming === null && (
          <GlassButton
            variant="ghost"
            className="px-3"
            aria-describedby={titleId}
            onClick={() => setRenaming(source.displayName ?? "")}
          >
            <Pencil className="size-4" aria-hidden />
            Premenovať
          </GlassButton>
        )}
        <ConfirmButton
          label="Odpojiť"
          confirmLabel={`Naozaj odpojiť ${title}?`}
          describedBy={titleId}
          icon={Unplug}
          disabled={isDisconnecting}
          onConfirm={() => void runDisconnect({ id: source.id })}
        />
      </div>
    </li>
  );
}
