"use client";

import { MapPin, Plus, Search } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { GlassBadge, GlassButton, GlassInput } from "@/components/glass";
import { ConfirmDeleteButton } from "@/components/settings/SettingsPrimitives";
import {
  addWeatherLocation,
  removeWeatherLocation,
  renameWeatherLocation,
  searchWeatherPlaces,
} from "@/lib/settings/actions";
import { MAX_WEATHER_LOCATIONS, type WeatherSettings as WeatherSettingsData } from "@/lib/settings/weather-locations";
import { cn } from "@/lib/utils";
import { setActiveWeatherLocation } from "@/lib/weather/actions";
import type { GeocodedPlace } from "@/lib/weather/geocode";

const coordinateFormatter = new Intl.NumberFormat("sk-SK", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

function PlaceSearch({
  onAdd,
  onManual,
  onCancel,
}: {
  onAdd: (place: GeocodedPlace) => void;
  onManual: () => void;
  onCancel: () => void;
}) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  type Results = { query: string; places: GeocodedPlace[]; error: string | null };
  const [results, setResults] = useState<Results | null>(null);
  const [isSearching, startSearch] = useTransition();
  const latest = useRef("");

  // Debounced: one server round-trip per pause in typing, and only the newest answer is shown.
  useEffect(() => {
    const trimmed = query.trim();
    latest.current = trimmed;
    if (trimmed.length < 2) return;
    const timer = setTimeout(() => {
      startSearch(async () => {
        const result = await searchWeatherPlaces(trimmed);
        if (latest.current === trimmed) setResults({ query: trimmed, ...result });
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const trimmed = query.trim();
  const shown = trimmed.length >= 2 && results?.query === trimmed ? results : null;

  return (
    <div className="flex flex-col gap-2 rounded-glass-sm bg-white/5 p-4">
      <label htmlFor={searchId} className="text-sm font-medium text-text-primary">
        Hľadať mesto alebo obec
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
          aria-hidden
        />
        <GlassInput
          id={searchId}
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="napr. Bratislava"
          className="w-full pl-9"
          autoComplete="off"
          aria-describedby={`${searchId}-status`}
        />
      </div>
      <p id={`${searchId}-status`} className="sr-only" aria-live="polite">
        {isSearching ? "Hľadám…" : shown ? `${shown.places.length} výsledkov` : ""}
      </p>
      {shown && (
        <ul className="flex flex-col" aria-label="Výsledky hľadania">
          {shown.error ? (
            <li className="py-2 text-sm text-negative">{shown.error}</li>
          ) : shown.places.length === 0 ? (
            <li className="py-2 text-sm text-text-muted">
              Nič sa nenašlo. Skús iný názov alebo zadaj súradnice.
            </li>
          ) : (
            shown.places.map((place) => (
              <li key={`${place.lat},${place.lon}`}>
                <button
                  type="button"
                  onClick={() => onAdd(place)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-glass-sm px-2 py-2 text-left hover:bg-white/5",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block text-sm text-text-primary">{place.name}</span>
                    {place.region && <span className="block truncate text-xs text-text-muted">{place.region}</span>}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-text-muted">
                    {coordinateFormatter.format(place.lat)}, {coordinateFormatter.format(place.lon)}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      <div className="flex flex-wrap justify-between gap-2 pt-1">
        <GlassButton type="button" variant="ghost" className="px-3" onClick={onManual}>
          Zadať súradnice ručne
        </GlassButton>
        <GlassButton type="button" variant="ghost" className="px-3" onClick={onCancel}>
          Zrušiť
        </GlassButton>
      </div>
    </div>
  );
}

function ManualPlaceForm({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [values, setValues] = useState({ name: "", lat: "", lon: "" });
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();
  const errorId = useId();

  return (
    <form
      className="flex flex-col gap-3 rounded-glass-sm bg-white/5 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        startSaving(async () => {
          const result = await addWeatherLocation(values);
          if (result.error) {
            setError(result.error);
            return;
          }
          toast.success(`${values.name.trim()} pridaná.`);
          onDone();
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem]">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-text-primary">
          Názov
          <GlassInput
            required
            value={values.name}
            maxLength={60}
            onChange={(e) => setValues({ ...values, name: e.target.value })}
            placeholder="Chata"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-text-primary">
          Šírka
          <GlassInput
            required
            inputMode="decimal"
            value={values.lat}
            onChange={(e) => setValues({ ...values, lat: e.target.value })}
            placeholder="49,1191"
            aria-describedby={error ? errorId : undefined}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-text-primary">
          Dĺžka
          <GlassInput
            required
            inputMode="decimal"
            value={values.lon}
            onChange={(e) => setValues({ ...values, lon: e.target.value })}
            placeholder="20,0608"
            aria-describedby={error ? errorId : undefined}
          />
        </label>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-negative">
          {error}
        </p>
      ) : (
        <p className="text-sm text-text-muted">Súradnice skopíruješ z Google Máp (pravý klik na miesto).</p>
      )}
      <div className="flex flex-wrap justify-between gap-2">
        <GlassButton type="button" variant="ghost" className="px-3" onClick={onBack}>
          Späť na hľadanie
        </GlassButton>
        <GlassButton type="submit" disabled={isSaving}>
          {isSaving ? "Pridávam…" : "Pridať"}
        </GlassButton>
      </div>
    </form>
  );
}

export function WeatherSettings({ weather }: { weather: WeatherSettingsData }) {
  const [mode, setMode] = useState<"closed" | "search" | "manual">("closed");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const { locations, activeId } = weather;
  const full = locations.length >= MAX_WEATHER_LOCATIONS;

  function run(action: () => Promise<{ error: string | null }>, success?: string) {
    startTransition(async () => {
      const result = await action();
      if (result.error) toast.error(result.error);
      else if (success) toast.success(success);
    });
  }

  // Esc unmounts the field; a blur fired on the way out must not save what Esc cancelled.
  const cancelled = useRef(false);

  function commitRename(id: string, previous: string) {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const name = renaming?.name.trim() ?? "";
    setRenaming(null);
    if (name && name !== previous) run(() => renameWeatherLocation({ id, name }));
  }

  return (
    <div className="flex flex-col gap-4" aria-busy={isPending}>
      <ul className="flex flex-col">
        {locations.map((location) => {
          const isActive = location.id === activeId;
          const isRenaming = renaming?.id === location.id;
          return (
            <li
              key={location.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/5 py-3 last:border-0"
            >
              <MapPin className={cn("size-4 shrink-0", isActive ? "text-accent" : "text-text-muted")} aria-hidden />
              <div className="min-w-0 flex-1 basis-[calc(100%-1.75rem)] sm:basis-0">
                {isRenaming ? (
                  <GlassInput
                    autoFocus
                    aria-label={`Nový názov pre ${location.name}`}
                    value={renaming.name}
                    maxLength={60}
                    onChange={(event) => setRenaming({ id: location.id, name: event.target.value })}
                    onBlur={() => commitRename(location.id, location.name)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.currentTarget.blur();
                      if (event.key === "Escape") {
                        cancelled.current = true;
                        setRenaming(null);
                      }
                    }}
                    className="w-full max-w-xs py-1.5"
                  />
                ) : (
                  <p className="truncate text-sm font-medium text-text-primary">
                    {location.name}
                    {isActive && <span className="sr-only"> (zobrazuje sa na Prehľade)</span>}
                  </p>
                )}
                <p className="text-xs tabular-nums text-text-muted">
                  {coordinateFormatter.format(location.lat)}, {coordinateFormatter.format(location.lon)}
                </p>
              </div>
              <div className="-ml-2 flex w-[calc(100%+0.5rem)] flex-wrap items-center gap-0.5 sm:ml-0 sm:w-auto sm:gap-1">
                {isActive ? (
                  <GlassBadge tone="positive" className="ml-2 sm:ml-0">
                    Na Prehľade
                  </GlassBadge>
                ) : (
                  <GlassButton
                    type="button"
                    variant="ghost"
                    className="px-2 py-1.5 sm:px-3"
                    disabled={isPending}
                    onClick={() =>
                      run(() => setActiveWeatherLocation(location.id), `${location.name} je na Prehľade.`)
                    }
                  >
                    Zobrazovať na Prehľade
                  </GlassButton>
                )}
                {!isRenaming && (
                  <GlassButton
                    type="button"
                    variant="ghost"
                    className="px-2 py-1.5 sm:px-3"
                    onClick={() => setRenaming({ id: location.id, name: location.name })}
                  >
                    Premenovať
                  </GlassButton>
                )}
                {locations.length > 1 && (
                  <ConfirmDeleteButton
                    disabled={isPending}
                    onConfirm={() => run(() => removeWeatherLocation(location.id), `${location.name} zmazaná.`)}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {mode === "closed" ? (
        <div className="flex flex-col gap-2">
          <GlassButton
            type="button"
            variant="secondary"
            className="self-start"
            disabled={full}
            onClick={() => setMode("search")}
          >
            <Plus className="size-4" aria-hidden />
            Pridať lokalitu
          </GlassButton>
          <p className="text-sm text-text-muted">
            {full
              ? "Máš 5 lokalít — najprv jednu zmaž."
              : `Najviac ${MAX_WEATHER_LOCATIONS} lokalít. Poslednú zmazať nejde.`}
          </p>
        </div>
      ) : mode === "search" ? (
        <PlaceSearch
          onAdd={(place) => {
            setMode("closed");
            run(
              () => addWeatherLocation({ name: place.name, lat: place.lat, lon: place.lon }),
              `${place.name} pridaná.`,
            );
          }}
          onManual={() => setMode("manual")}
          onCancel={() => setMode("closed")}
        />
      ) : (
        <ManualPlaceForm onBack={() => setMode("search")} onDone={() => setMode("closed")} />
      )}
    </div>
  );
}
