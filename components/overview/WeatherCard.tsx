import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, Sun } from "lucide-react";

import { WeatherLocationSwitcher } from "@/components/overview/WeatherLocationSwitcher";
import { GlassCard, SectionHeader } from "@/components/glass";
import { formatTemperatureC } from "@/lib/format";
import { getWeather } from "@/lib/weather/open-meteo";
import { getWeatherSettings } from "@/lib/weather/settings";
import type { WeatherSnapshot } from "@/types/overview";

const CONDITION_ICON: Record<WeatherSnapshot["condition"], typeof Sun> = {
  clear: Sun,
  cloudy: Cloud,
  rain: CloudRain,
  snow: CloudSnow,
  storm: CloudLightning,
  fog: CloudFog,
};

export async function WeatherCard() {
  const { locations, activeId } = await getWeatherSettings();
  const active = locations.find((location) => location.id === activeId) ?? locations[0];
  const weather = await getWeather(active.lat, active.lon);
  const Icon = CONDITION_ICON[weather.condition];

  return (
    <GlassCard className="flex flex-col gap-3">
      <SectionHeader level="card" title="Počasie" />
      {/* With more places the switcher itself names the active one, on the left: on a phone the + button sits
          over the card's right edge (F7 block I), so nothing to tap lives there. */}
      {locations.length > 1 ? (
        <WeatherLocationSwitcher locations={locations} activeId={activeId} />
      ) : (
        <p className="text-sm text-text-muted">{active.name}</p>
      )}
      <div className="flex items-center gap-3">
        <Icon className="size-9 text-text-primary" aria-hidden />
        <p className="font-display text-3xl font-semibold tabular-nums text-text-primary">
          {formatTemperatureC(weather.temperatureC)}
        </p>
      </div>
      <p className="text-sm text-text-muted">Vlhkosť {weather.humidityPercent} %</p>
    </GlassCard>
  );
}
