import type { MetadataRoute } from "next";

import { ICONS } from "@/lib/pwa/icons";

/**
 * Installable app (plan F7 §7). One fixed theme_color: the glass base is the same under every colour theme,
 * and a per-theme value would need a dynamic root, breaking the static shell.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Life Dashboard",
    short_name: "Life",
    description: "Financie, úlohy, ciele, návyky a kalendár na jednom mieste.",
    lang: "sk",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0a0a10",
    theme_color: "#0a0a10",
    icons: [
      { src: ICONS.any192, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: ICONS.any512, sizes: "512x512", type: "image/png", purpose: "any" },
      // The artwork scaled into the central safe circle on its own black, for launchers that mask the icon.
      { src: ICONS.maskable512, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
