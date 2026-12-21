import { defineConfig } from "@playwright/test";

export const FIXTURE_URL = "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "*.e2e.ts",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  webServer: {
    command: "pnpm exec vite tests/e2e/fixture --host 127.0.0.1 --port 4173 --strictPort",
    url: FIXTURE_URL,
    reuseExistingServer: !process.env.CI,
  },
});
