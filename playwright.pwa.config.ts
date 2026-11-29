import { defineConfig } from "@playwright/test";

import { assertNotProdSupabase } from "./e2e/prod-guard";

// PWA checks (plan F7 §7) need a production build: the service worker registers only there. A separate config
// so the everyday suite keeps running against `next dev`; run with `npm run test:e2e:pwa` (block A runs both).
try {
  process.loadEnvFile(".env.local");
} catch {
  // Missing .env.local is caught with a clear message inside the setup test.
}
assertNotProdSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL);

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  retries: 0,
  reporter: "list",
  use: { baseURL },
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
  projects: [
    { name: "setup", testMatch: /global\.setup\.ts/ },
    {
      name: "pwa",
      dependencies: ["setup"],
      testMatch: /pwa\.spec\.ts/,
      use: { storageState: "e2e/.auth/state.json" },
    },
  ],
});
