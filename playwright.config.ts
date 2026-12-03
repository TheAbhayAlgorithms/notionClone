import { defineConfig, devices } from "@playwright/test";

const E2E_PORT = 3100;
const BASE_URL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: `pnpm exec next dev -p ${E2E_PORT}`,
      url: BASE_URL,
      reuseExistingServer: false,
      timeout: 120 * 1000,
      env: {
        AUTH_URL: BASE_URL,
        NEXT_PUBLIC_APP_URL: BASE_URL,
        NEXT_PUBLIC_REALTIME_URL: "ws://localhost:1234",
      },
    },
    {
      command: "pnpm realtime",
      port: 1234,
      reuseExistingServer: false,
      timeout: 60 * 1000,
      env: {
        REALTIME_PORT: "1234",
      },
    },
  ],
});
