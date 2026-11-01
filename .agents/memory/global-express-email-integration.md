---
name: Global Express email integration
description: The application's customer emails use the connected Gmail API integration.
---

Use the connected Gmail API through Replit's connectors SDK for customer OTPs, account links, and notification outbox delivery. Messages are sent from the connected mailbox; avoid logging recipient addresses or message contents.

**Why:** The user chose Gmail instead of domain-based email providers to avoid requiring a purchased sender domain.

**How to apply:** Preserve the outbox and use Gmail's messages.send API. Include a stable Message-ID and check the Sent folder before retrying because Gmail sends are not idempotent. Confirm before sending one-off test messages.
