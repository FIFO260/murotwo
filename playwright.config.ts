import { defineConfig } from "@playwright/test";

import { assertNotProdSupabase } from "./e2e/prod-guard";

// Playwright doesn't load .env.local itself (only `next dev` does, for the
// webServer it starts) — process.loadEnvFile is Node's built-in since 20.6,
// no dotenv dependency needed for just this.
try {
  process.loadEnvFile(".env.local");
} catch {
  // Missing .env.local is caught with a clear message inside the setup test.
}

// Before the dev server even starts: e2e writes and deletes data, so it never
// runs against the production project (plan F7 §17). global.setup.ts checks again.
assertNotProdSupabase(process.env.NEXT_PUBLIC_SUPABASE_URL);

const PORT = 3000;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  // Every spec drives the same dedicated test user against one dev server —
  // parallel files interfere (shared Overview/prefs, dev-server load);
  // verified in F5: all specs pass serially, three failed with 4 workers.
  workers: 1,
  // The flows run ~20 s against `next dev`; in a full serial run the habits
  // flow (~20 s alone) hit the 30 s default under dev-server load (F5).
  timeout: 60_000,
  retries: 0,
  reporter: "list",
  use: {
    baseURL,
  },
  webServer: {
    command: "npm run dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    // Starts with no saved session — it's the one that creates
    // e2e/.auth/state.json, so it can't depend on that file existing yet.
    { name: "setup", testMatch: /global\.setup\.ts/ },
    {
      name: "e2e",
      dependencies: ["setup"],
      testMatch: /.*\.spec\.ts/,
      // Needs a production build (service workers register only there): playwright.pwa.config.ts.
      testIgnore: /pwa\.spec\.ts/,
      use: { storageState: "e2e/.auth/state.json" },
    },
  ],
});
