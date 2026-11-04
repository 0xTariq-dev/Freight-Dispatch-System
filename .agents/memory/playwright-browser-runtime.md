---
name: Playwright browser runtime
description: Browser executable setup for running the freight app's Playwright tests in this workspace.
---

When Playwright's own browser cache is empty, use the workspace's preinstalled Chromium executable by setting `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/repl/tools/bin/chromium` for the test command.

**Why:** The environment can include system Chromium without the browser binary Playwright expects in its cache, causing tests to fail before launching.

**How to apply:** If a Playwright run reports that its browser executable is missing, check for `/repl/tools/bin/chromium` and set the config's executable-path environment variable for that run instead of changing project dependencies.
