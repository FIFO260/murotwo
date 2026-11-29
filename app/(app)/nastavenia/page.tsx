import { Suspense } from "react";

import { SectionHeader, Skeleton } from "@/components/glass";
import { SettingsPageContent, type AppInfo } from "@/components/settings/SettingsPageContent";
import { getSettingsPageData } from "@/lib/settings/queries";

const buildTimeFormatter = new Intl.DateTimeFormat("sk-SK", {
  timeZone: "Europe/Bratislava",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Inlined at build time by next.config.ts (`env`). */
function appInfo(): AppInfo {
  const builtAt = process.env.APP_BUILD_TIME ? new Date(process.env.APP_BUILD_TIME) : null;
  return {
    version: process.env.APP_VERSION ?? "—",
    commit: process.env.APP_COMMIT ?? "dev",
    builtAt: builtAt && !Number.isNaN(builtAt.getTime()) ? buildTimeFormatter.format(builtAt) : "—",
  };
}

async function SettingsSection() {
  const data = await getSettingsPageData();
  return <SettingsPageContent data={data} appInfo={appInfo()} />;
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader title="Nastavenia" description="Vzhľad, počasie, skratky a čo beží za verzia." />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <SettingsSection />
      </Suspense>
    </div>
  );
}
