import { Inbox, Wallet } from "lucide-react";
import { notFound } from "next/navigation";

import { ThemeSwitcher } from "@/components/providers/ThemeSwitcher";
import { getCurrentTheme } from "@/lib/theme/get-current-theme";
import { DEFAULT_THEME } from "@/lib/theme/themes";
import {
  EmptyState,
  GlassBadge,
  GlassButton,
  GlassCard,
  GlassCheckbox,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
  GlassDialogTrigger,
  GlassInput,
  GlassList,
  GlassListRow,
  GlassPanel,
  GlassSelect,
  GlassSelectContent,
  GlassSelectItem,
  GlassSelectTrigger,
  GlassSelectValue,
  GlassSheet,
  GlassSheetClose,
  GlassSheetContent,
  GlassSheetDescription,
  GlassSheetTitle,
  GlassSheetTrigger,
  GlassTabs,
  GlassTabsContent,
  GlassTabsList,
  GlassTabsTrigger,
  GlassTooltip,
  GlassTooltipProvider,
  ProgressBar,
  ProgressRing,
  SectionHeader,
  Skeleton,
  StatTile,
} from "@/components/glass";

export default async function DevUiPage() {
  // Component gallery for development only — never part of the deployed app.
  if (process.env.NODE_ENV !== "development") notFound();

  const theme = await getCurrentTheme();

  return (
    <GlassTooltipProvider>
      <main className="mx-auto flex max-w-4xl flex-col gap-10 p-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-3xl font-semibold text-text-primary">Glass komponenty</h1>
          <p className="text-text-muted">Galéria pre /impeccable critique a audit — všetky 4 témy.</p>
          <ThemeSwitcher initialTheme={theme === "custom" ? DEFAULT_THEME : theme} />
        </div>

        <section className="flex flex-col gap-4">
          <SectionHeader title="Glass úrovne" description="subtle · glass · strong · solid" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <GlassPanel level="subtle">subtle</GlassPanel>
            <GlassPanel level="glass">glass</GlassPanel>
            <GlassPanel level="strong">strong</GlassPanel>
            <GlassPanel level="solid">solid</GlassPanel>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassCard" />
          <GlassCard>Bežná karta na bento gride.</GlassCard>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassButton" />
          <div className="flex flex-wrap items-center gap-3">
            <GlassButton variant="primary">Primary</GlassButton>
            <GlassButton variant="secondary">Secondary</GlassButton>
            <GlassButton variant="ghost">Ghost</GlassButton>
            <GlassButton variant="icon" aria-label="Pridať">
              +
            </GlassButton>
            <GlassButton variant="primary" disabled>
              Disabled
            </GlassButton>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassBadge" />
          <div className="flex flex-wrap gap-2">
            <GlassBadge tone="neutral">Neutral</GlassBadge>
            <GlassBadge tone="positive">+12,5 %</GlassBadge>
            <GlassBadge tone="negative">-4,2 %</GlassBadge>
            <GlassBadge tone="warning">Blíži sa limit</GlassBadge>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassTooltip" />
          <GlassTooltip content="Toto je tooltip v glass-strong úrovni.">
            <GlassButton variant="secondary" className="self-start">
              Hover ma
            </GlassButton>
          </GlassTooltip>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="StatTile" />
          <GlassCard>
            <StatTile
              label="Čisté imanie"
              value={24_180_00}
              format="eur"
              changePercent={3.4}
              sparkline={[12, 14, 13, 16, 18, 17, 19, 21]}
            />
          </GlassCard>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="ProgressRing / ProgressBar" />
          <GlassCard className="flex flex-wrap items-center gap-8">
            <ProgressRing value={72} />
            <div className="flex-1">
              <ProgressBar value={72} tone="accent" />
            </div>
            <div className="flex-1">
              <ProgressBar value={92} tone="negative" />
            </div>
          </GlassCard>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="Skeleton" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassList" />
          <GlassCard>
            <GlassList>
              <GlassListRow leading={<Wallet className="size-4" />} trailing="−24,90 €">
                Potraviny
              </GlassListRow>
              <GlassListRow leading={<Wallet className="size-4" />} trailing="+2 450,00 €">
                Výplata
              </GlassListRow>
              <GlassListRow leading={<Wallet className="size-4" />} trailing="−650,00 €">
                Nájom
              </GlassListRow>
            </GlassList>
          </GlassCard>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="EmptyState" />
          <GlassCard>
            <EmptyState icon={Inbox} title="Žiadne úlohy na dnes" description="Pridaj novú cez „+“." />
          </GlassCard>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassInput" />
          <GlassInput placeholder="Zadaj text…" className="max-w-xs" />
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassCheckbox" />
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-text-secondary">
              <GlassCheckbox />
              Nezaškrtnuté
            </label>
            <label className="flex items-center gap-2 text-sm text-text-secondary">
              <GlassCheckbox defaultChecked />
              Zaškrtnuté
            </label>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassSelect" />
          <GlassSelect defaultValue="bratislava">
            <GlassSelectTrigger className="w-48">
              <GlassSelectValue />
            </GlassSelectTrigger>
            <GlassSelectContent>
              <GlassSelectItem value="bratislava">Bratislava</GlassSelectItem>
              <GlassSelectItem value="kosice">Košice</GlassSelectItem>
            </GlassSelectContent>
          </GlassSelect>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassTabs" />
          <GlassTabs defaultValue="overview">
            <GlassTabsList>
              <GlassTabsTrigger value="overview">Overview</GlassTabsTrigger>
              <GlassTabsTrigger value="financie">Financie</GlassTabsTrigger>
              <GlassTabsTrigger value="ulohy">Úlohy</GlassTabsTrigger>
            </GlassTabsList>
            <GlassTabsContent value="overview" className="pt-3 text-text-secondary">
              Obsah Overview tabu.
            </GlassTabsContent>
            <GlassTabsContent value="financie" className="pt-3 text-text-secondary">
              Obsah Financie tabu.
            </GlassTabsContent>
            <GlassTabsContent value="ulohy" className="pt-3 text-text-secondary">
              Obsah Úlohy tabu.
            </GlassTabsContent>
          </GlassTabs>
        </section>

        <section className="flex flex-col gap-4">
          <SectionHeader title="GlassDialog" />
          <GlassDialog>
            <GlassDialogTrigger asChild>
              <GlassButton variant="secondary" className="self-start">
                Otvoriť dialóg
              </GlassButton>
            </GlassDialogTrigger>
            <GlassDialogContent>
              <GlassDialogTitle className="font-display text-lg font-semibold">
                Ukážkový dialóg
              </GlassDialogTitle>
              <GlassDialogDescription className="text-sm text-text-muted">
                Glass-strong povrch, vycentrovaný.
              </GlassDialogDescription>
              <div className="mt-4 flex justify-end gap-2">
                <GlassDialogClose asChild>
                  <GlassButton variant="ghost">Zavrieť</GlassButton>
                </GlassDialogClose>
              </div>
            </GlassDialogContent>
          </GlassDialog>
        </section>

        <section className="flex flex-col gap-4 pb-10">
          <SectionHeader title="GlassSheet" />
          <GlassSheet>
            <GlassSheetTrigger asChild>
              <GlassButton variant="secondary" className="self-start">
                Otvoriť sheet
              </GlassButton>
            </GlassSheetTrigger>
            <GlassSheetContent side="bottom">
              <GlassSheetTitle className="font-display text-lg font-semibold">
                Ukážkový sheet
              </GlassSheetTitle>
              <GlassSheetDescription className="text-sm text-text-muted">
                Použité pre mobilné „Viac“ menu.
              </GlassSheetDescription>
              <div className="mt-4 flex justify-end gap-2">
                <GlassSheetClose asChild>
                  <GlassButton variant="ghost">Zavrieť</GlassButton>
                </GlassSheetClose>
              </div>
            </GlassSheetContent>
          </GlassSheet>
        </section>
      </main>
    </GlassTooltipProvider>
  );
}
