---
name: PNPM runtime verification
description: Verify installed workspace executables after dependency resolution changes.
---

After a lockfile update, verify the actual package versions resolved from each affected workspace before treating an audit as proof that runtime dependencies are patched.

**Why:** The lockfile resolved patched Vite, while workspace symlinks still pointed to the older executable; the audit result alone did not reflect what the running app used.

**How to apply:** After dependency changes, check versions with `pnpm --filter <workspace> exec <package> --version`; if an executable does not match the lockfile, refresh the installation before restarting workflows.
