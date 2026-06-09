---
name: connect-pg-simple session table
description: Why createTableIfMissing breaks in esbuild and how to handle it
---

## Rule
Do NOT use `createTableIfMissing: true` with connect-pg-simple when the server is bundled with esbuild.

**Why:** connect-pg-simple@10 reads `table.sql` from its package directory at runtime via `fs.readFile`. esbuild bundles JS but does not copy the SQL file, so the path `/dist/table.sql` doesn't exist and the table creation fails silently. Sessions then fail to persist.

**How to apply:** Create the `user_sessions` table manually with psql before first run:

```sql
CREATE TABLE IF NOT EXISTS "user_sessions" (
  "sid" varchar NOT NULL COLLATE "default",
  "sess" json NOT NULL,
  "expire" timestamp(6) NOT NULL
) WITH (OIDS=FALSE);

ALTER TABLE "user_sessions" ADD CONSTRAINT "session_pkey" PRIMARY KEY ("sid") NOT DEFERRABLE INITIALLY IMMEDIATE;

CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "user_sessions" ("expire");
```

In app.ts, use `{ pool, tableName: "user_sessions" }` only (no `createTableIfMissing`).
