"use client";

import { Plus } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AppleConnectDialog } from "@/components/calendar/sources/AppleConnectDialog";
import { IcsSubscribeDialog } from "@/components/calendar/sources/IcsSubscribeDialog";
import { PROVIDER_META, SourceCard } from "@/components/calendar/sources/SourceCard";
import { GlassBadge, GlassButton, GlassCard, GlassCheckbox } from "@/components/glass";
import { UNTAGGED } from "@/lib/calendar/calc/items";
import type { CalendarLayers } from "@/lib/calendar/calc/merge";
import { setCalendarPrefs } from "@/lib/calendar/prefs/actions";
import type { CalendarSourceView } from "@/lib/calendar/sources/types";
import { cn } from "@/lib/utils";

function Section({
  title,
  description,
  className,
  children,
}: {
  title: string;
  description?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <GlassCard className={cn("flex h-auto flex-col gap-3", className)}>
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-base font-semibold text-text-primary">{title}</h2>
        {description && <p className="max-w-prose text-pretty text-sm text-text-secondary">{description}</p>}
      </div>
      {children}
    </GlassCard>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const hintId = useId();
  return (
    <div className="flex flex-col gap-0.5 rounded-glass-sm px-2 py-1.5 hover:bg-white/[0.04]">
      <label className="flex cursor-pointer items-start gap-3 text-sm text-text-primary">
        <GlassCheckbox
          className="mt-0.5"
          checked={checked}
          // The hint as a description, not part of the name (a 20-word name — F5 E1 critique).
          aria-describedby={hint ? hintId : undefined}
          onCheckedChange={(value) => onChange(value === true)}
        />
        {label}
      </label>
      {hint && (
        <p id={hintId} className="pl-9 text-xs text-text-muted text-pretty">
          {hint}
        </p>
      )}
    </div>
  );
}

const CONNECTABLE: CalendarSourceView["provider"][] = ["apple"];

/** "Pripojiť znova" for a source whose access ran out — the same dialog as connecting, bound to the source. */
function reconnectControl(source: CalendarSourceView): ReactNode {
  const trigger = <GlassButton className="px-3">Pripojiť znova</GlassButton>;
  if (source.provider === "apple") {
    return <AppleConnectDialog appleId={source.accountLabel ?? undefined} trigger={trigger} />;
  }
  if (source.provider === "ics") return <IcsSubscribeDialog sourceId={source.id} trigger={trigger} />;
  return null;
}

/**
 * /kalendar/zdroje — the permanent home of calendar sources and layers
 * (F7 /nastavenia will only link here): own-event tags, the task layer and
 * the connected external sources. Providers without a connection show as
 * "Nepripojené"; connecting arrives with blocks G/P/N.
 */
export function CalendarSourcesContent({
  tags,
  initialLayers,
  sources,
  nowISO,
}: {
  tags: string[];
  initialLayers: CalendarLayers;
  sources: CalendarSourceView[];
  nowISO: string;
}) {
  const connected = new Set(sources.map((source) => source.provider));
  // Only providers that can actually be connected get a tile: Google and Notion were skipped in F5
  // (blocks G/N), and a "Nepripojené" tile with no action read as broken (E1 critique). .ics can be
  // added any number of times, so it always has its own tile.
  const notConnected = CONNECTABLE.filter((provider) => !connected.has(provider));
  const [layers, setLayers] = useState(initialLayers);
  const hidden = new Set(layers.hiddenTags);

  function update(next: CalendarLayers) {
    const previous = layers;
    setLayers(next);
    void setCalendarPrefs(next).then((result) => {
      if (result.error) {
        toast.error(result.error);
        setLayers(previous);
      }
    });
  }

  function setTagVisible(tag: string, visible: boolean) {
    const next = new Set(hidden);
    if (visible) next.delete(tag);
    else next.add(tag);
    update({ ...layers, hiddenTags: [...next] });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section
        title="Vlastné udalosti"
        description="Štítky fungujú ako podkalendáre — skrytý štítok zmizne z kalendára aj z Prehľadu."
      >
        <div className="flex flex-col">
          {tags.map((tag) => (
            <ToggleRow key={tag} label={tag} checked={!hidden.has(tag)} onChange={(visible) => setTagVisible(tag, visible)} />
          ))}
          <ToggleRow label="Bez štítku" checked={!hidden.has(UNTAGGED)} onChange={(visible) => setTagVisible(UNTAGGED, visible)} />
        </div>
      </Section>

      <Section title="Zdravie" description="Termíny preventívnych prehliadok ako vrstva v kalendári aj na Prehľade.">
        <ToggleRow
          label="Zobrazovať termíny prehliadok"
          checked={layers.healthLayer}
          onChange={(visible) => update({ ...layers, healthLayer: visible })}
        />
      </Section>

      <Section title="Úlohy" description="Úlohy s termínom ako vrstva v kalendári.">
        <ToggleRow
          label="Zobrazovať úlohy s termínom"
          checked={layers.tasksLayer}
          onChange={(visible) => update({ ...layers, tasksLayer: visible })}
        />
      </Section>

      <Section
        title="Externé kalendáre"
        description="Len na čítanie — zmeny sa robia v pôvodnom kalendári. Prihlasovacie údaje sú uložené šifrovane."
        className="lg:col-span-2"
      >
        {sources.length > 0 && (
          <ul className="grid items-start gap-3 lg:grid-cols-2">
            {sources.map((source) => (
              <SourceCard
                key={source.id}
                source={source}
                nowISO={nowISO}
                reconnect={source.status === "connected" ? null : reconnectControl(source)}
              />
            ))}
          </ul>
        )}
        <ul className="grid gap-2 sm:grid-cols-2">
          {notConnected.map((provider) => (
            <li key={provider} className="flex flex-col gap-1 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-3">
              <span className="flex items-center justify-between gap-2 text-sm font-medium text-text-secondary">
                {PROVIDER_META[provider].name}
                <GlassBadge>Nepripojené</GlassBadge>
              </span>
              <span className="text-xs text-text-muted">{PROVIDER_META[provider].description}</span>
              <AppleConnectDialog
                trigger={
                  <GlassButton variant="secondary" className="mt-1 w-fit px-3">
                    Pripojiť
                  </GlassButton>
                }
              />
            </li>
          ))}
          <li className="flex flex-col items-start gap-2 rounded-glass-sm bg-[var(--glass-subtle-bg)] p-3">
            <span className="flex flex-col gap-1">
              <span className="text-sm font-medium text-text-secondary">{PROVIDER_META.ics.name}</span>
              <span className="text-xs text-text-muted">{PROVIDER_META.ics.description}</span>
            </span>
            <IcsSubscribeDialog
              trigger={
                <GlassButton variant="secondary" className="px-3">
                  <Plus className="size-4" aria-hidden />
                  Pridať odber
                </GlassButton>
              }
            />
          </li>
        </ul>
        <ToggleRow
          label="Zlúčiť rovnaké udalosti naprieč zdrojmi"
          hint="Podľa názvu, začiatku a konca. Tá istá pozvánka (rovnaké iCal UID) sa zlučuje vždy."
          checked={layers.heuristicDedupe}
          onChange={(on) => update({ ...layers, heuristicDedupe: on })}
        />
      </Section>
    </div>
  );
}
