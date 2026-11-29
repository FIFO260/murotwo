"use client";

import { useState, useTransition } from "react";

import { setActiveWeatherLocation } from "@/lib/weather/actions";
import { cn } from "@/lib/utils";
import type { WeatherLocation } from "@/types/overview";

type WeatherLocationSwitcherProps = {
  locations: WeatherLocation[];
  activeId: string;
};

export function WeatherLocationSwitcher({ locations, activeId }: WeatherLocationSwitcherProps) {
  const [active, setActive] = useState(activeId);
  const [pending, startTransition] = useTransition();

  if (locations.length < 2) return null;

  return (
    <div role="group" aria-label="Lokalita počasia" className="-ml-2 flex flex-wrap gap-1">
      {locations.map((location) => (
        <button
          key={location.id}
          type="button"
          disabled={pending}
          aria-pressed={active === location.id}
          onClick={() => {
            setActive(location.id);
            startTransition(async () => {
              await setActiveWeatherLocation(location.id);
            });
          }}
          className={cn(
            "touch-target rounded-glass-sm px-2 py-1 text-xs disabled:opacity-50",
            active === location.id ? "bg-accent text-accent-foreground" : "text-text-muted hover:bg-white/5",
          )}
        >
          {location.name}
        </button>
      ))}
    </div>
  );
}
