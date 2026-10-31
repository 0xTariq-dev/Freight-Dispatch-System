---
name: Freight Manager status badges
description: Contrast and semantic-color requirements for delivery status labels.
---

Show localized, normalized shipment status names in every visible badge and selector; keep database enum values internal for filtering and updates. Use solid semantic status colors with matching theme foreground tokens.

**Why:** The product owner reported both low-contrast labels and raw database status values appearing in the UI.

**How to apply:** Map persisted status enums to localized names for display in tables, filters, detail views, and dashboard widgets. Keep badges tied to the Askolo success, warning, info, and destructive tokens, including matching foreground tokens.
