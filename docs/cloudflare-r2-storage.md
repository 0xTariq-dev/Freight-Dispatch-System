# Private Cloudflare R2 file storage

The app stores delivery signatures/photos and retained bank statement uploads in the private `global-express-private-uploads` R2 bucket. The bucket has no public domain configured. The browser never receives R2 credentials or direct bucket access; authenticated API routes read and write the objects.

## App configuration

The API server and migration script use these settings:

- `CLOUDFLARE_R2_ACCOUNT_ID` — shared, non-secret Cloudflare account ID
- `CLOUDFLARE_R2_BUCKET` — shared bucket name
- `CLOUDFLARE_R2_ACCESS_KEY_ID` — Replit Secret
- `CLOUDFLARE_R2_SECRET_ACCESS_KEY` — Replit Secret

Create an R2 API token restricted to this bucket with Object Read and Write permissions. Add its Access Key ID and Secret Access Key through Replit Secrets; never put either credential in source code or chat. The app uses the S3-compatible R2 API from the server.

## Move existing file data from PostgreSQL

First preview the migration counts:

```sh
NODE_ENV=development pnpm --filter @workspace/scripts run migrate:legacy-uploads
```

Copy files to R2 and record their private object keys while keeping database copies:

```sh
NODE_ENV=development pnpm --filter @workspace/scripts run migrate:legacy-uploads -- --apply
```

After confirming the copied files are available, remove the legacy database copies. The script checks that each R2 object exists before clearing its matching database bytes:

```sh
NODE_ENV=development pnpm --filter @workspace/scripts run migrate:legacy-uploads -- --apply --prune
```

The migration is idempotent. It only operates against the development database and does not alter production data. Existing records continue to use their database copy until they have an R2 key; new uploads go directly to R2.

Retained bank statements keep their existing 12-month expiry. Expiry cleanup removes the private R2 object before deleting its database record; if object deletion fails, the record remains for a later retry.
