import { Suspense } from "react";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Toaster } from "sonner";

import { CustomBackgroundLayer } from "@/components/background/CustomBackgroundLayer";
import { BottomNav } from "@/components/layout/BottomNav";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { CommandPaletteProvider } from "@/components/layout/CommandPaletteProvider";
import { CreateActionProvider } from "@/components/layout/CreateActionProvider";
import { RecurringPaymentsCatchUp } from "@/components/finance/RecurringPaymentsCatchUp";
import { QuickEntryProvider } from "@/components/finance/quick-entry/QuickEntryProvider";
import { QuickTransactionDialog } from "@/components/finance/quick-entry/QuickTransactionDialog";
import { Fab } from "@/components/layout/Fab";
import { PageTransition } from "@/components/layout/PageTransition";
import { ShellScroll } from "@/components/layout/ShellScroll";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { GlassTooltipProvider } from "@/components/glass";
import { ActiveThemeProvider } from "@/components/providers/ActiveThemeProvider";
import { ServiceWorkerRegistration } from "@/components/pwa/ServiceWorkerRegistration";
import { ShellSettingsProvider } from "@/components/providers/ShellSettingsProvider";
import { getSessionState, isFullyAuthenticated } from "@/lib/auth/dal";
import { getQuickEntryContext } from "@/lib/finance/quick-entry/queries";
import { getActiveBackground } from "@/lib/background/queries";
import { getHabitsToday } from "@/lib/habits/queries";
import { getShellSettings } from "@/lib/settings/queries";
import { getThemeFromCookies } from "@/lib/theme/get-current-theme";

async function AuthGate({ children }: { children: ReactNode }) {
  const session = await getSessionState();

  if (!session) {
    redirect("/prihlasenie");
  }
  // Password accepted, second factor still owed (or not set up yet) — not back
  // to /prihlasenie, which proxy.ts would bounce straight back here.
  if (!isFullyAuthenticated(session)) {
    redirect(session.hasVerifiedFactor ? "/prihlasenie/overenie" : "/prihlasenie/nastavenie");
  }

  return <>{children}</>;
}

async function Shell({ children }: { children: ReactNode }) {
  const [{ theme, customColors }, habitsToday, quickEntry, shellSettings] = await Promise.all([
    getThemeFromCookies(),
    getHabitsToday(),
    getQuickEntryContext(),
    getShellSettings(),
  ]);
  const activeBackground = await getActiveBackground(shellSettings.backgroundId);

  return (
    <ActiveThemeProvider initialTheme={theme} initialCustomColors={customColors}>
      <ShellSettingsProvider settings={shellSettings}>
        <CommandPaletteProvider>
          <QuickEntryProvider>
            <CreateActionProvider>
            <GlassTooltipProvider>
              {/* Skip link (F7 block A): without it a keyboard tabs through 11–21 shell controls on every page. */}
              <a
                href="#obsah"
                className={
                  "sr-only z-50 rounded-glass-sm bg-[var(--glass-solid-bg)] px-4 py-2 text-sm font-medium " +
                  "text-text-primary focus:not-sr-only focus:fixed focus:left-3 " +
                  "focus:top-[calc(0.75rem+env(safe-area-inset-top))]"
                }
              >
                Preskočiť na obsah
              </a>
              <div className="flex min-h-screen">
                <Sidebar />
                {/* Phones: ShellScroll is the scroll area between the safe areas; its bottom padding lets the last
                    content scroll above the nav pill (4rem) and the + button over it (top at 8.25rem). */}
                <ShellScroll
                  // lg: the document scrolls; an iPad standalone app still has a status bar inset to clear.
                  className="flex min-w-0 flex-1 flex-col gap-4 p-3 pb-36 lg:pb-3 lg:pt-[calc(0.75rem+env(safe-area-inset-top))]"
                >
                  <Topbar />
                  <main id="obsah" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
                    <PageTransition>{children}</PageTransition>
                  </main>
                </ShellScroll>
              </div>
              <CustomBackgroundLayer background={activeBackground} videoOnMobile={shellSettings.videoOnMobile} />
              <BottomNav />
              <Fab />
              <CommandPalette habitsToday={habitsToday} />
              <QuickTransactionDialog context={quickEntry} />
              {/* On phones, toasts sit above the bottom-nav pill instead of over it. */}
              <Toaster
                theme="dark"
                position="bottom-right"
                mobileOffset={{ bottom: "calc(var(--shell-bottom) + 4.75rem)" }}
              />
              <RecurringPaymentsCatchUp />
              <ServiceWorkerRegistration />
            </GlassTooltipProvider>
            </CreateActionProvider>
          </QuickEntryProvider>
        </CommandPaletteProvider>
      </ShellSettingsProvider>
    </ActiveThemeProvider>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AuthGate>
        <Shell>{children}</Shell>
      </AuthGate>
    </Suspense>
  );
}
