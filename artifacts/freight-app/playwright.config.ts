import { defineConfig, devices } from "@playwright/test";

const port = 4193;
const chromiumExecutablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    launchOptions: chromiumExecutablePath ? { executablePath: chromiumExecutablePath } : undefined,
    baseURL: `http://app.localhost:${port}`,
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `PORT=${port} BASE_PATH=/ PORTAL_CANONICAL_HOST=connected.localhost pnpm --filter @workspace/freight-app run dev`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
