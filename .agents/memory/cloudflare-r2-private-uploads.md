---
name: Private Cloudflare R2 uploads
description: Storage boundary for Global Express delivery proof media and retained reconciliation statements.
---

Keep delivery signatures/photos and retained statement originals in private Cloudflare R2, accessed through authenticated server routes rather than browser-facing bucket URLs.

**Why:** The user selected Cloudflare R2 for uploads that had been stored temporarily in the database.

**How to apply:** Keep R2 credentials in Replit Secrets, scope them to the app bucket, retain statement expiry behavior, and verify stored objects before removing any legacy database copy.
