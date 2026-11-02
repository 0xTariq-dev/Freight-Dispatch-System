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
- Use distinct `app`, `drivers`, and `customers` subdomains with separate portal shells in one deployment, shared staff/driver sign-in, and portal-specific navigation. Replace existing routes without redirects.
- Build the driver experience as an installable PWA with offline queuing for milestone updates and proof files.
- Drivers may update pickup/delivery and hub milestones, submit proof of delivery, and report failed deliveries. Capture GPS for each update and allow access to customer phone numbers.
- Route failed-delivery reports to both the shipment timeline and exception queue.
- Keep GPS coordinates staff-only for 30 days. If GPS is unavailable, allow a reasoned override.
- Cache assigned active shipments only, auto-sync queued actions when online, and remove offline proof files after successful sync.
- Protect reopening offline driver data with an app PIN.
- Before moving the driver PWA to its new origin, require queued work to sync; drivers must initialize offline access again because browser storage is origin-specific.
- Staff sessions may be shared by the `app` and `drivers` portals, but the customer portal must ignore staff sessions and reject staff-only API routes, including general staff auth endpoints; customer authentication remains separate.
- Reject API requests from unconfigured hosts instead of letting them bypass portal routing.

**Why:** The user selected distinct customer and staff/driver trust boundaries. A root-domain cookie used to share staff and driver sessions is sent to sibling subdomains, so the customer host must not treat it as an authenticated staff session. Unknown hosts must not get a permissive fallback around those boundaries.

**How to apply:** Enforce customer access at the client/shipment relationship boundary and driver access at the assigned-shipment boundary. At each portal host, allow only that portal's APIs and skip staff-session middleware on the customer host. Keep proof media hidden from customers, leave shipment assignment in staff, capture proof in the driver portal, and make GPS capture specific to milestone updates rather than continuous tracking.
