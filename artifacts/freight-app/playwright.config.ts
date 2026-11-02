import { defineConfig, devices } from "@playwright/test";

const port = 4193;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://app.localhost:${port}`,
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `PORT=${port} BASE_PATH=/ pnpm --filter @workspace/freight-app run dev`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
