---
name: Global Express email integration
description: The application's customer emails use the connected Replit Resend API integration.
---

Use the connected Replit Resend API through its connectors SDK for customer OTPs, account links, and notification outbox delivery. The user chose this instead of a direct API key and approved the SDK despite no verifiable public package-license metadata at the time.

**Why:** Avoid a separate Resend API key while following the user's selected integration.

**How to apply:** Preserve this connector path for email-related changes. Ask before replacing it with direct-key authentication.
