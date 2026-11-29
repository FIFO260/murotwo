import { Geist, Space_Grotesk } from "next/font/google";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { BuiltInBackground } from "@/components/background/BuiltInBackground";
import { ICONS } from "@/lib/pwa/icons";
import { themeInitScript } from "@/lib/theme/custom-cookie";

import "./globals.css";

const geist = Geist({
  subsets: ["latin-ext"],
  weight: "variable",
  variable: "--font-geist",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin-ext"],
  weight: "variable",
  variable: "--font-space-grotesk",
});

export const metadata: Metadata = {
  title: "Life Dashboard",
  robots: { index: false, follow: false },
  // iOS reads these, not the manifest, for a home-screen app (plan F7 §7).
  appleWebApp: { capable: true, title: "Life", statusBarStyle: "black-translucent" },
  // Explicit, versioned links (not the app/icon file convention): new artwork bumps ICON_VERSION.
  icons: {
    icon: [
      { url: ICONS.favicon, sizes: "16x16 32x32", type: "image/x-icon" },
      { url: ICONS.favicon32, sizes: "32x32", type: "image/png" },
      { url: ICONS.favicon16, sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: ICONS.apple, sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  // No themeColor (F7 block I): nothing may tint the status bar — the background shows through it edge to edge
  // (apple-mobile-web-app-status-bar-style black-translucent). The manifest keeps its theme_color for the splash.
  colorScheme: "dark",
  // Content under the notch/home indicator; the safe-area paddings keep controls out of it.
  viewportFit: "cover",
  // Chrome/Android: the keyboard resizes the layout, so sheets stay above it (iOS: useKeyboardInset).
  interactiveWidget: "resizes-content",
};

// Reads the theme cookies and stamps data-theme (plus a custom pair's colour
// tokens) before first paint. Runs as a plain browser script (not next/headers
// cookies()) specifically to stay outside Cache Components' dynamic-API/Suspense
// rules — see vault/wiki/entities/nextjs-16.md. Source: lib/theme/custom-cookie.ts.
const THEME_INIT_SCRIPT = themeInitScript();

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="sk"
      suppressHydrationWarning
      className={`${geist.variable} ${spaceGrotesk.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <div aria-hidden data-background className="fixed inset-0 -z-20 h-full w-full overflow-hidden">
          {/* Themes are accent colours only (F7 N0): this built-in video is the
              background under every theme unless a custom one is chosen. */}
          <BuiltInBackground />
        </div>
        <div
          aria-hidden
          data-background
          className="fixed inset-0 -z-10 bg-black"
          style={{ opacity: "var(--scrim-opacity)" }}
        />
        {children}
      </body>
    </html>
  );
}
