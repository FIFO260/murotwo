"use client";

import { LogOut, ShieldAlert, ShieldCheck } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { GlassButton } from "@/components/glass";
import { useActiveTheme } from "@/components/providers/ActiveThemeProvider";
import { AppearanceSettings, BUILT_IN_BACKGROUND_NAME } from "@/components/settings/AppearanceSettings";
import { SettingsLinkRow, SettingsSection, SettingsSwitch } from "@/components/settings/SettingsPrimitives";
import { DataExport } from "@/components/settings/DataExport";
import { DisplayNameSettings } from "@/components/settings/DisplayNameSettings";
import { WeatherSettings } from "@/components/settings/WeatherSettings";
import { logout } from "@/lib/auth/actions";
import { setKeyboardShortcuts } from "@/lib/settings/actions";
import type { SettingsPageData } from "@/lib/settings/queries";
import { themeLabel } from "@/lib/theme/themes";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { id: "profil", label: "Profil" },
  { id: "vzhlad", label: "Vzhľad" },
  { id: "pocasie", label: "Počasie" },
  { id: "kalendar", label: "Kalendár" },
  { id: "financie", label: "Financie" },
  { id: "zabezpecenie", label: "Zabezpečenie" },
  { id: "data", label: "Dáta" },
  { id: "o-appke", label: "O appke" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export type AppInfo = { version: string; commit: string; builtAt: string };

function locationCount(count: number) {
  if (count === 1) return "1 lokalita";
  return `${count} ${count < 5 ? "lokality" : "lokalít"}`;
}

export function SettingsPageContent({ data, appInfo }: { data: SettingsPageData; appInfo: AppInfo }) {
  const { theme } = useActiveTheme();
  const [openSections, setOpenSections] = useState<Set<SectionId>>(() => new Set<SectionId>(["vzhlad"]));
  const [, startTransition] = useTransition();
  const [shortcuts, setOptimisticShortcuts] = useOptimistic(data.keyboardShortcuts);

  const toggle = (id: SectionId) =>
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const sectionProps = (id: SectionId) => ({ id, open: openSections.has(id), onToggle: () => toggle(id) });

  const currentThemeLabel = themeLabel(theme);
  const backgroundName = data.backgrounds.find((bg) => bg.id === data.backgroundId)?.name ?? BUILT_IN_BACKGROUND_NAME;
  const activeLocation = data.weather.locations.find((l) => l.id === data.weather.activeId);
  const singleFactor = data.factorCount === 1;

  function toggleShortcuts(next: boolean) {
    startTransition(async () => {
      setOptimisticShortcuts(next);
      const result = await setKeyboardShortcuts(next);
      if (result.error) toast.error(result.error);
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[11rem_minmax(0,1fr)] lg:items-start">
      <nav aria-label="Sekcie nastavení" className="hidden lg:sticky lg:top-3 lg:block">
        <ul className="flex flex-col gap-0.5">
          {SECTIONS.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className={cn(
                  "block rounded-glass-sm px-3 py-2 text-sm text-text-primary hover:bg-white/10",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                )}
              >
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex min-w-0 max-w-4xl flex-col gap-4">
        <SettingsSection {...sectionProps("profil")} title="Profil" summary={data.displayName ?? "Bez mena"}>
          <DisplayNameSettings displayName={data.displayName} />
        </SettingsSection>

        <SettingsSection
          {...sectionProps("vzhlad")}
          title="Vzhľad"
          summary={`${currentThemeLabel} · pozadie „${backgroundName}“`}
        >
          <AppearanceSettings
            backgrounds={data.backgrounds}
            backgroundId={data.backgroundId}
            videoOnMobile={data.videoOnMobile}
            savedCustomColors={data.customColors}
          />
        </SettingsSection>

        <SettingsSection
          {...sectionProps("pocasie")}
          title="Počasie"
          summary={`${activeLocation?.name ?? "—"} · ${locationCount(data.weather.locations.length)}`}
        >
          <WeatherSettings weather={data.weather} />
        </SettingsSection>

        <SettingsSection
          {...sectionProps("kalendar")}
          title="Kalendár"
          summary={shortcuts ? "Skratky zapnuté" : "Skratky vypnuté"}
        >
          <div className="flex flex-col gap-3">
            <SettingsSwitch
              checked={shortcuts}
              onChange={toggleShortcuts}
              label="Jednoklávesové skratky"
              description={
                "N nová udalosť, T dnes, ← → posun, 1–4 zobrazenie. Ctrl/Cmd+K a Ctrl/Cmd+Shift+E fungujú vždy."
              }
            />
            <SettingsLinkRow
              href="/kalendar/zdroje"
              title="Zdroje kalendára"
              description="Google, Apple, Notion a .ics odkazy"
            />
          </div>
        </SettingsSection>

        <SettingsSection {...sectionProps("financie")} title="Financie" summary="Účty, kategórie">
          <div className="flex flex-col">
            <SettingsLinkRow href="/financie/ucty" title="Účty" description="Bankové účty, hotovosť, brokeri" />
            <SettingsLinkRow
              href="/financie/kategorie"
              title="Kategórie"
              description="Výdavky a príjmy, podkategórie"
            />
          </div>
        </SettingsSection>

        <SettingsSection
          {...sectionProps("zabezpecenie")}
          title="Zabezpečenie"
          summary={`${data.factorCount} ${data.factorCount === 1 ? "overovací faktor" : "overovacie faktory"}`}
        >
          <div className="flex flex-col gap-3">
            {singleFactor ? (
              <p className="flex items-start gap-2 rounded-glass-sm bg-warning/10 px-3 py-2 text-sm text-warning">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                Máš len jeden faktor — keď stratíš telefón, do appky sa nedostaneš.
              </p>
            ) : (
              <p className="flex items-center gap-2 text-sm text-text-primary">
                <ShieldCheck className="size-4 text-positive" aria-hidden />
                {data.factorCount} overovacie aplikácie
              </p>
            )}
            <SettingsLinkRow
              href="/zabezpecenie"
              title="Správa zabezpečenia"
              description="Faktory, odhlásenie ostatných zariadení"
            />
          </div>
        </SettingsSection>

        <SettingsSection {...sectionProps("data")} title="Dáta" summary="Export JSON alebo CSV">
          <DataExport />
        </SettingsSection>

        <SettingsSection {...sectionProps("o-appke")} title="O appke" summary={`Verzia ${appInfo.version}`}>
          <div className="flex flex-col gap-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-text-muted">Verzia</dt>
              <dd className="tabular-nums text-text-primary">{appInfo.version}</dd>
              <dt className="text-text-muted">Commit</dt>
              <dd className="tabular-nums text-text-primary">{appInfo.commit}</dd>
              <dt className="text-text-muted">Zostavené</dt>
              <dd className="tabular-nums text-text-primary">{appInfo.builtAt}</dd>
            </dl>
            <GlassButton type="button" variant="ghost" className="self-start px-3" onClick={() => logout()}>
              <LogOut className="size-4" aria-hidden />
              Odhlásiť sa
            </GlassButton>
          </div>
        </SettingsSection>
      </div>
    </div>
  );
}
