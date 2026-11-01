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
- Allow return, address/date change, and cancellation requests. Operations review shipment edits; admins handle returns. Send email updates for all selected event groups: milestones, out-for-delivery/delivery, receipts/refunds, and failed deliveries/requests.
- Driver access should support both restricted Operations accounts and a custom Driver role. Dispatchers assign shipments.
- Users with delivery-manage permission may assign shipments.
- Build the driver experience as an installable PWA with offline queuing for milestone updates and proof files.
- Drivers may update pickup/delivery and hub milestones, submit proof of delivery, and report failed deliveries. Capture GPS for each update and allow access to customer phone numbers.
- Route failed-delivery reports to both the shipment timeline and exception queue.
- Keep GPS coordinates staff-only for 30 days. If GPS is unavailable, allow a reasoned override.
- Cache assigned active shipments only, auto-sync queued actions when online, and remove offline proof files after successful sync.
- Protect reopening offline driver data with an app PIN.

**Why:** The user selected these behaviors while scoping the customer portal and driver workflow.

**How to apply:** Enforce customer access at the client/shipment relationship boundary and driver access at the assigned-shipment boundary. Keep proof media hidden from customers and make GPS capture specific to milestone updates, not continuous tracking.
