---
name: Global Express exception SLA
description: Product decisions for the operational exception queue and acknowledgment lifecycle.
---

# Exception and SLA policy

- Keep one shared, unassigned queue for overdue shipments, due-soon shipments, stalled milestones, and overdue return-condition approvals.
- Acknowledgment is shared across staff, does not assign or change the shipment/return, and does not manually hide an exception while its condition remains active.
- Clear exceptions automatically when their triggering condition clears.
- Admins configure due-soon days, stalled-milestone hours, and return-approval hours. Defaults are one day and 24 hours for each hour-based threshold; overdue begins after the scheduled date passes.
- Only admins configure and audit SLA thresholds. Returned-item condition approval remains admin-only.
- A shipment with no recorded milestone is not labeled stalled; this avoids treating legacy records without milestone history as confirmed stalls.

**Why:** The user chose these four exception categories, a shared queue, admin-configurable thresholds, and automatic clearing. Legacy shipments may predate milestone tracking.

**How to apply:** Keep exception detection derived from current operational records. Do not add assignments, notification channels, or manual dismissal without a new product decision.
