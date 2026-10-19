import { defineConfig, devices } from "@playwright/test";

// Browser tests (ADR-004): production build of the web app with a stand-in API (e2e/fake-api.mjs)
// and a stand-in Matomo (started by e2e/analytics.spec.ts). Own ports, so a local stack on 3000
// does not interfere. Chromium resolves *.localhost to 127.0.0.1, so app.localhost is the
// developer area, localhost the public site. Run: pnpm test:e2e (E2E_OHNE_BUILD=1 reuses .next).
export const PORT = Number(process.env.E2E_PORT ?? 3197);
export const MARKETING_URL = `http://localhost:${PORT}`;
export const APP_URL = `http://app.localhost:${PORT}`;
export const FAKE_API_PORT = Number(process.env.E2E_API_PORT ?? PORT + 1);
export const MATOMO_PORT = Number(process.env.E2E_MATOMO_PORT ?? PORT + 2);
export const MATOMO_TOKEN = "e2e-matomo-token-nur-fuer-tests";
export const MATOMO_SITE_ID = "7";

const API = `http://127.0.0.1:${FAKE_API_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: { trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node e2e/fake-api.mjs",
      url: `${API}/health`,
      reuseExistingServer: false,
      env: { FAKE_API_PORT: String(FAKE_API_PORT) },
    },
    {
      // The API rewrites in next.config.ts are fixed at build time, so the build needs the stand-in too.
      command: `${process.env.E2E_OHNE_BUILD ? "" : "pnpm build && "}pnpm start -H 0.0.0.0 -p ${PORT}`,
      url: `${MARKETING_URL}/healthz`,
      timeout: 300_000,
      reuseExistingServer: false,
      env: {
        API_INTERNAL_URL: API,
        MATOMO_URL: `http://127.0.0.1:${MATOMO_PORT}`,
        MATOMO_SITE_ID,
        MATOMO_TOKEN,
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
