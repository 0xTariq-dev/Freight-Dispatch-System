---
name: Customer portal and driver workflow
description: Confirmed product choices for customer shipment visibility and driver operations.
---

# Confirmed concept decisions

- Customer access starts with a tracking number plus verification. Customers may request account access, which requires approval.
- Verified guest tracking is limited to one shipment's status and timeline; only admins approve customer-account access requests.
- Support multiple customer logins for one client and allow one account to link to multiple clients.
- Customer visibility includes shipment status/timeline, recipient and delivery time, receipt/refund status, and return or change requests. Do not expose signature or photo proof media.
- Show up to 12 months of shipment history and send customer updates by email.
- Support both verified guest tracking and customer accounts after approval. Verify tracking lookups with an email one-time code; approved accounts may sign in with a password or email link.
- Allow return, address/date change, and cancellation requests. Operations review shipment edits; admins handle returns. The selected customer-update events are milestones, out-for-delivery/delivery, receipts/refunds, and failed deliveries/requests; route routine updates for synthetic/demo contacts to in-app notifications instead of attempting email delivery.
- Drivers sign in directly to the driver portal; admins may switch from the staff app. Custom staff roles land in the staff app by default.
- Staff assign shipments from the staff app. Drivers capture and sync delivery proof in the driver portal; audited, reason-required admin corrections remain in staff.
- Use one shared host with path-selected shells: staff `/`, drivers `/driver`, and customers `/portal`. Apply these paths on every Replit-managed or custom domain connected to the app; do not infer portal from hostname or redirect legacy routes.
- Build the driver experience as an installable PWA with offline queuing for milestone updates and proof files.
- Drivers may update pickup/delivery and hub milestones, submit proof of delivery, and report failed deliveries. Capture GPS for each update and allow access to customer phone numbers.
- Route failed-delivery reports to both the shipment timeline and exception queue.
- Keep GPS coordinates staff-only for 30 days. If GPS is unavailable, allow a reasoned override.
- Cache assigned active shipments only, auto-sync queued actions when online, and remove offline proof files after successful sync.
- Use a device-managed, non-extractable key for offline data instead of driver-created PINs. After online validation, clear same-owner legacy PIN caches; do not offer PIN recovery.
- Before moving the driver PWA to its new origin, require queued work to sync; drivers must initialize offline access again because browser storage is origin-specific.
- Keep staff sessions host-only and use them across staff and driver paths on the current host. Customer sign-in remains a separate session; customer API endpoints must not load a staff session.
- Reject API requests from hosts not listed in Replit's connected-domain environment; paths select the portal API boundary only after the host is trusted.

**Why:** The user chose path-based portals because the current Replit domain is not a root domain and wants the same paths on any connected host. With all portals on one origin, hostname-based isolation and shared subdomain cookies are no longer appropriate; endpoint authentication and role/ownership checks remain the security boundary.

**How to apply:** Enforce customer access at the client/shipment relationship boundary and driver access at the assigned-shipment boundary. Classify API boundaries by API route path on any trusted host, and skip staff-session middleware for customer-portal API paths. Keep proof media hidden from customers, leave shipment assignment in staff, capture proof in the driver portal, and make GPS capture specific to milestone updates rather than continuous tracking.

## Driver offline-vault direction

Use a device-managed, non-extractable encryption key; do not ask drivers to create, remember, or recover a PIN. After online validation for the matching driver, clear the obsolete PIN-protected local cache and initialize a new managed vault. Keep another driver's cache untouched until that driver signs in, syncs queued work, and ends the shift.

**Why:** The user confirmed the previous PIN-protected offline data has been synced and authorized removing PIN recovery. Per-driver PINs were considered a recovery and data-loss risk, especially when forgotten or when devices change hands.

**How to apply:** Keep the handoff guarded by online sync and an empty queue. Synced server records must remain unchanged when clearing the old local cache. Explain that device loss before sync can still lose offline-only updates, and that the managed browser key relies on the device's screen lock rather than hardware-backed protection.
