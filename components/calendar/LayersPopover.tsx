"use client";

import { Layers } from "lucide-react";
import Link from "next/link";

import { ResponsiveOverlay } from "@/components/calendar/ResponsiveOverlay";
import { dotStyle } from "@/components/calendar/itemStyle";
import {
  GlassButton,
  GlassCheckbox,
} from "@/components/glass";
import { HEALTH_LAYER_COLOR, TASK_LAYER_COLOR } from "@/lib/calendar/colors";
import { UNTAGGED } from "@/lib/calendar/calc/items";
import type { CalendarLayers } from "@/lib/calendar/calc/merge";

export type ExternalLayer = { id: string; name: string; color: string; enabled: boolean };

function LayerRow({
  label,
  color,
  checked,
  onChange,
}: {
  label: string;
  /** Omitted for own-event tags — they have no colour of their own. */
  color?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-glass-sm px-1.5 py-1.5 text-sm text-text-secondary hover:bg-white/[0.06] hover:text-text-primary">
      <GlassCheckbox checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      {color && <span className="size-2 shrink-0 rounded-full" style={dotStyle(color)} aria-hidden />}
      <span className="truncate">{label}</span>
    </label>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="px-1.5 pb-0.5 text-xs font-medium text-text-muted">{title}</p>
      {children}
    </div>
  );
}

export function LayersPopover({
  layers,
  tags,
  external,
  onLayersChange,
  onExternalToggle,
}: {
  layers: CalendarLayers;
  tags: string[];
  external: ExternalLayer[];
  onLayersChange: (layers: CalendarLayers) => void;
  onExternalToggle: (calendarId: string, enabled: boolean) => void;
}) {
  const hidden = new Set(layers.hiddenTags);
  const setTagVisible = (tag: string, visible: boolean) => {
    const next = new Set(hidden);
    if (visible) next.delete(tag);
    else next.add(tag);
    onLayersChange({ ...layers, hiddenTags: [...next] });
  };
  const hiddenCount =
    layers.hiddenTags.length +
    (layers.tasksLayer ? 0 : 1) +
    (layers.healthLayer ? 0 : 1) +
    external.filter((c) => !c.enabled).length;

  return (
    <ResponsiveOverlay
      title="Vrstvy"
      showTitle
      align="end"
      className="flex w-72 flex-col gap-3"
      trigger={
        // Visible count instead of an aria-label on a plain span, which screen readers skip (A17).
        <GlassButton variant="secondary" className="relative px-3">
          <Layers className="size-4" aria-hidden />
          {/* Icon-only on phones (one-row toolbar); the hidden count turns into an accent dot there. */}
          <span className="max-sm:sr-only">Vrstvy</span>
          {hiddenCount > 0 && (
            <>
              <span className="tabular-nums text-text-muted max-sm:sr-only">· {hiddenCount} skryté</span>
              <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent sm:hidden" aria-hidden />
            </>
          )}
        </GlassButton>
      }
    >
      <Group title="Vlastné udalosti">
        {tags.map((tag) => (
          <LayerRow
            key={tag}
            label={tag}
            checked={!hidden.has(tag)}
            onChange={(visible) => setTagVisible(tag, visible)}
          />
        ))}
        <LayerRow
          label="Bez štítku"
          checked={!hidden.has(UNTAGGED)}
          onChange={(visible) => setTagVisible(UNTAGGED, visible)}
        />
      </Group>
      <Group title="Zdravie">
        <LayerRow
          label="Termíny prehliadok"
          color={HEALTH_LAYER_COLOR}
          checked={layers.healthLayer}
          onChange={(visible) => onLayersChange({ ...layers, healthLayer: visible })}
        />
      </Group>
      <Group title="Úlohy">
        <LayerRow
          label="Úlohy s termínom"
          color={TASK_LAYER_COLOR}
          checked={layers.tasksLayer}
          onChange={(visible) => onLayersChange({ ...layers, tasksLayer: visible })}
        />
      </Group>
      {external.length > 0 && (
        <Group title="Externé kalendáre">
          {external.map((calendar) => (
            <LayerRow
              key={calendar.id}
              label={calendar.name}
              color={calendar.color}
              checked={calendar.enabled}
              onChange={(enabled) => onExternalToggle(calendar.id, enabled)}
            />
          ))}
        </Group>
      )}
      <Link
        href="/kalendar/zdroje"
        className="px-1.5 text-sm text-text-primary underline decoration-accent decoration-2 underline-offset-4 hover:decoration-text-primary"
      >
        Spravovať zdroje a farby
      </Link>
    </ResponsiveOverlay>
  );
}
