import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const port = Number(process.env.PLAYWRIGHT_PORT ?? 4179);
const baseURL = `http://127.0.0.1:${port}`;
const basePath = '/askolo-design-system/';
const browserExecutable =
  process.env.CHROMIUM_PATH ??
  ['/repl/tools/bin/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(
    (candidate) => existsSync(candidate),
  );

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  timeout: 20_000,
  expect: {
    timeout: 5_000,
  },
  use: {
    baseURL,
    browserName: 'chromium',
    headless: true,
    launchOptions: {
      ...(browserExecutable ? { executablePath: browserExecutable } : {}),
      args: ['--no-sandbox'],
    },
  },
  webServer: {
    command: `PORT=${port} BASE_PATH=${basePath} pnpm run dev`,
    url: `${baseURL}${basePath}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});