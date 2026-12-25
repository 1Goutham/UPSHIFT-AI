import { defineConfig } from "@playwright/test";

/**
 * Sweeps every page of the production build (run `npm run build` first).
 * The other suites use the dev server, which hides problems that only exist
 * once the app is built. Set DATABASE_URL to run it against real PostgreSQL.
 */
const PORT = 3202;
export default defineConfig({
  testDir: "./e2e",
  testMatch: "production.spec.ts",
  timeout: 60_000,
  use: { baseURL: `http://localhost:${PORT}`, launchOptions: process.env.UPSHIFT_CHROMIUM_PATH ? { executablePath: process.env.UPSHIFT_CHROMIUM_PATH } : {} },
  webServer: [
    { command: "node e2e/fixtures/server.mjs", port: 4556, env: { FIXTURE_PORT: "4556" }, reuseExistingServer: true },
    {
      command: `npx next start -p ${PORT}`,
      url: `http://localhost:${PORT}/api/health`,
      env: { ...(process.env as Record<string, string>), PGLITE_DIR: "memory://", UPSHIFT_STORAGE: "database", XAI_API_KEY: "fake-key", XAI_API_BASE: "http://127.0.0.1:4556/v1", UPSHIFT_AUTH_RATE_LIMIT: "200" },
    },
  ],
});
