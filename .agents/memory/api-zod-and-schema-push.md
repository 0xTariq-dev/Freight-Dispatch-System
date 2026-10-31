---
name: API Zod and Replit schema push
description: Workspace dependency resolution and safe PostgreSQL schema pushes for server-side Zod and nullable OIDC subjects.
---

When an API-server package imports `zod/v4`, declare Zod as a direct dependency in that package. A sibling workspace package using Zod does not make the dependency resolvable through pnpm's isolated package links.

For the nullable Replit OIDC subject, represent uniqueness as a partial unique index (`replit_subject IS NOT NULL`). Drizzle Kit may otherwise stop and offer to truncate a non-empty users table when adding a unique constraint. Confirm the column is new or has no duplicates, create the partial index non-destructively in the development database, then rerun schema push.

**Why:** The API server build failed despite workspace typechecking, and schema push refused to proceed non-interactively rather than risking existing user rows.

**How to apply:** Check the actual server package resolution and database diff before retrying; never accept a table truncate to add optional identity metadata.
