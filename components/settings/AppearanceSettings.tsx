"use client";

import { Check, Film, ImageIcon } from "lucide-react";
import { useId, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { GlassInput } from "@/components/glass";
import { useActiveTheme } from "@/components/providers/ActiveThemeProvider";
import { CustomColorsPanel, CustomColorsTile } from "@/components/settings/CustomColors";
import { BackgroundUploadTile } from "@/components/settings/BackgroundUpload";
import {
  ConfirmDeleteButton,
  FOCUS_RING,
  SettingsSubHeading,
  SettingsSwitch,
} from "@/components/settings/SettingsPrimitives";
import { deleteBackground } from "@/lib/background/actions";
import { formatBytes } from "@/lib/format";
import type { CustomBackground } from "@/lib/settings/queries";
import { renameBackground, setBackground, setBackgroundScrim, setVideoOnMobile } from "@/lib/settings/actions";
import { setCustomColors, setTheme } from "@/lib/theme/actions";
import { CUSTOM_THEME, DEFAULT_THEME, THEME_ACCENTS, THEMES, type ThemeId } from "@/lib/theme/themes";
import { cn } from "@/lib/utils";

export const BUILT_IN_BACKGROUND_NAME = "Atrament";

export const MAX_CUSTOM_BACKGROUNDS = 5;

function ThemePicker({ savedCustomColors }: { savedCustomColors: [string, string] | null }) {
  const { theme, setActiveTheme, customColors: deviceColors, setCustomColors: setDeviceColors } = useActiveTheme();
  const [editing, setEditing] = useState(false);
  // The device's pair (cookie / just saved) wins over the row read when the page rendered.
  const customColors = deviceColors ?? savedCustomColors;

  async function choose(next: ThemeId) {
    setEditing(false);
    const previous = theme;
    setActiveTheme(next);
    const result = await setTheme(next);
    if (result.error) {
      setActiveTheme(previous);
      toast.error(result.error);
    }
  }

  async function saveCustom(colors: [string, string]): Promise<string | null> {
    const result = await setCustomColors({ primary: colors[0], secondary: colors[1] });
    if (result.error) return result.error;
    setDeviceColors(colors);
    setActiveTheme(CUSTOM_THEME);
    setEditing(false);
    toast.success("Vlastné farby sú uložené.");
    return null;
  }

  const fallbackPair: [string, string] = [...THEME_ACCENTS[theme === CUSTOM_THEME ? DEFAULT_THEME : theme]];

  return (
    <div className="flex flex-col gap-3">
      <SettingsSubHeading>Farby</SettingsSubHeading>
      <div
        role="radiogroup"
        aria-label="Farby"
        className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))]"
      >
        {THEMES.map((t) => {
          const selected = !editing && t.id === theme;
          const [accent, contrast] = THEME_ACCENTS[t.id];
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => choose(t.id)}
              className={cn(
                "flex items-center gap-2.5 rounded-glass-sm bg-white/5 px-2.5 py-3 text-left hover:bg-white/10",
                "sm:gap-3 sm:px-3",
                FOCUS_RING,
                selected && "bg-white/10 ring-2 ring-accent",
              )}
            >
              <span className="relative flex shrink-0" aria-hidden>
                <span className="size-6 rounded-full sm:size-7" style={{ background: accent }} />
                <span
                  className="-ml-2 size-6 rounded-full ring-2 ring-black/60 sm:-ml-2.5 sm:size-7"
                  style={{ background: contrast }}
                />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-text-primary">{t.label}</span>
              {selected && <Check className="size-4 shrink-0 text-accent" aria-hidden />}
            </button>
          );
        })}
        <CustomColorsTile
          selected={editing || theme === CUSTOM_THEME}
          colors={customColors}
          onClick={() => setEditing(true)}
        />
      </div>
      {editing && (
        <CustomColorsPanel
          initial={customColors ?? fallbackPair}
          onCancel={() => setEditing(false)}
          onSave={saveCustom}
        />
      )}
    </div>
  );
}

function GalleryTile({
  selected,
  onSelect,
  name,
  meta,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  name: string;
  meta: ReactNode;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "relative flex aspect-[16/10] flex-col justify-end overflow-hidden rounded-glass-sm bg-white/5 text-left",
        FOCUS_RING,
        selected && "ring-2 ring-accent ring-offset-2 ring-offset-black",
      )}
    >
      {children}
      <span
        className={cn(
          "relative flex items-end justify-between gap-2 px-2.5 pb-2 pt-6",
          "bg-gradient-to-t from-black/85 via-black/50 to-transparent",
        )}
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-white">{name}</span>
          <span className="flex items-center gap-1 text-xs text-white/80">{meta}</span>
        </span>
        {selected && (
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
            <Check className="size-3.5" aria-hidden />
          </span>
        )}
      </span>
    </button>
  );
}

function SelectedBackgroundPanel({ background }: { background: CustomBackground }) {
  const nameId = useId();
  const scrimId = useId();
  const [name, setName] = useState(background.name);
  const [scrim, setScrim] = useState(background.scrimPct);

  async function commitName() {
    const trimmed = name.trim();
    if (!trimmed || trimmed === background.name) {
      setName(background.name);
      return;
    }
    const result = await renameBackground({ id: background.id, name: trimmed });
    if (result.error) {
      toast.error(result.error);
      setName(background.name);
    }
  }

  async function commitScrim(value: number) {
    if (value === background.scrimPct) return;
    const result = await setBackgroundScrim({ id: background.id, scrimPct: value });
    if (result.error) {
      toast.error(result.error);
      setScrim(background.scrimPct);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-glass-sm bg-white/5 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor={nameId} className="text-sm font-medium text-text-primary">
            Názov
          </label>
          <GlassInput
            id={nameId}
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            className="sm:max-w-sm"
          />
        </div>
        <ConfirmDeleteButton
          label="Zmazať pozadie"
          onConfirm={async () => {
            const result = await deleteBackground(background.id);
            if (result.error) toast.error(result.error);
            else toast(`Pozadie „${background.name}“ je zmazané — späť na vstavané video.`);
          }}
        />
      </div>
      <p className="text-sm tabular-nums text-text-muted">
        {background.kind === "video" ? "Video" : "Fotka"}
        {background.width && background.height ? ` · ${background.width} × ${background.height}` : ""} ·{" "}
        {formatBytes(background.sizeBytes)}
      </p>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between">
          <label htmlFor={scrimId} className="text-sm font-medium text-text-primary">
            Stmavenie
          </label>
          <output htmlFor={scrimId} className="text-sm tabular-nums text-text-secondary">
            {scrim} %
          </output>
        </div>
        <input
          id={scrimId}
          type="range"
          min={background.minScrimPct}
          max={80}
          step={5}
          value={scrim}
          onChange={(event) => setScrim(Number(event.target.value))}
          onPointerUp={(event) => commitScrim(Number(event.currentTarget.value))}
          onKeyUp={(event) => commitScrim(Number(event.currentTarget.value))}
          className="w-full accent-[var(--accent)]"
        />
        <p className="text-sm text-text-muted">
          {background.minScrimPct > 20
            ? `Najmenej ${background.minScrimPct} % — pri menej by sa text na skle nad týmto pozadím zle čítal.`
            : "Svetlé fotky potrebujú viac, aby sa text na skle dal čítať."}
        </p>
      </div>
    </div>
  );
}

export function AppearanceSettings({
  backgrounds,
  backgroundId,
  videoOnMobile,
  savedCustomColors,
}: {
  backgrounds: CustomBackground[];
  backgroundId: string | null;
  videoOnMobile: boolean;
  savedCustomColors: [string, string] | null;
}) {
  const [, startTransition] = useTransition();
  const [optimisticBackgroundId, setOptimisticBackgroundId] = useOptimistic(backgroundId);
  const [optimisticVideoOnMobile, setOptimisticVideoOnMobile] = useOptimistic(videoOnMobile);
  const active = backgrounds.find((bg) => bg.id === optimisticBackgroundId) ?? null;

  function select(id: string | null) {
    startTransition(async () => {
      setOptimisticBackgroundId(id);
      const result = await setBackground(id);
      if (result.error) toast.error(result.error);
    });
  }

  function toggleVideoOnMobile(next: boolean) {
    startTransition(async () => {
      setOptimisticVideoOnMobile(next);
      const result = await setVideoOnMobile(next);
      if (result.error) toast.error(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <ThemePicker savedCustomColors={savedCustomColors} />
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <SettingsSubHeading>Pozadie</SettingsSubHeading>
          <span className="text-sm tabular-nums text-text-muted">
            Vlastné {backgrounds.length} / {MAX_CUSTOM_BACKGROUNDS}
          </span>
        </div>
        <div role="radiogroup" aria-label="Pozadie" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <GalleryTile
            selected={optimisticBackgroundId === null}
            onSelect={() => select(null)}
            name={BUILT_IN_BACKGROUND_NAME}
            meta={
              <>
                <Film className="size-3.5" aria-hidden />
                Vstavané · video
              </>
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- static poster, already the right size */}
            <img src="/videos/ink-violet-poster-v1.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
          </GalleryTile>
          {backgrounds.map((bg) => {
            const KindIcon = bg.kind === "video" ? Film : ImageIcon;
            return (
              <GalleryTile
                key={bg.id}
                selected={bg.id === optimisticBackgroundId}
                onSelect={() => select(bg.id)}
                name={bg.name}
                meta={
                  <>
                    <KindIcon className="size-3.5" aria-hidden />
                    {bg.kind === "video" ? "Video" : "Fotka"} · {formatBytes(bg.sizeBytes)}
                  </>
                }
              >
                {bg.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed Storage URL, already ~480 px
                  <img src={bg.thumbUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-text-muted" aria-hidden>
                    <KindIcon className="size-6" />
                  </span>
                )}
              </GalleryTile>
            );
          })}
          <BackgroundUploadTile full={backgrounds.length >= MAX_CUSTOM_BACKGROUNDS} />
        </div>
      </div>
      {active ? (
        <SelectedBackgroundPanel key={active.id} background={active} />
      ) : (
        <p className="text-sm text-text-muted">
          Vstavané video, platí pri každých farbách. Nedá sa premenovať ani zmazať a do limitu 5 sa neráta.
        </p>
      )}
      <SettingsSwitch
        checked={optimisticVideoOnMobile}
        onChange={toggleVideoOnMobile}
        label="Video na mobile"
        description={
          "Vypnuté: na telefóne len statický obrázok z videa — šetrí dáta aj batériu. Fotiek sa to netýka."
        }
      />
    </div>
  );
}
