---
name: Playwright browser runtime
description: Browser executable setup for running the freight app's Playwright tests in this workspace.
---

When Playwright's own browser cache is empty, use the workspace's preinstalled Chromium executable by setting `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/repl/tools/bin/chromium` for the test command.

This project's Vite development server did not reach `navigator.serviceWorker.ready` during browser tests. For IndexedDB restart checks, reopen the app with the network available, then switch offline before unlocking; test offline app-shell startup separately against a built app.

**Why:** The environment can include system Chromium without the browser binary Playwright expects in its cache, causing tests to fail before launching.

**How to apply:** If a Playwright run reports that its browser executable is missing, check for `/repl/tools/bin/chromium` and set the config's executable-path environment variable for that run instead of changing project dependencies. Keep persistence tests independent of development service-worker readiness; use a production-like build to verify offline shell startup.
