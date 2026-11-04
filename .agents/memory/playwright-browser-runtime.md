---
name: Playwright browser runtime
description: Browser executable setup for running the freight app's Playwright tests in this workspace.
---

When Playwright's own browser cache is empty, use the workspace's preinstalled Chromium executable by setting `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/repl/tools/bin/chromium` for the test command.

Vite copies public service-worker scripts without parsing them, so a production build can succeed while the worker fails to register at runtime. Check public worker syntax with `node --check`, and verify PWA shell startup against a built preview rather than relying only on Vite dev.

**Why:** A malformed public worker previously passed the build and left PWA install/offline behavior broken; dev-server behavior is not a substitute for a production-preview check.

**How to apply:** If Playwright cannot find its browser, use `/repl/tools/bin/chromium` instead of changing dependencies. Before shipping PWA changes, syntax-check the public worker, verify manifest assets and service-worker activation in a built preview, then test a cached driver workspace after an offline reload.
