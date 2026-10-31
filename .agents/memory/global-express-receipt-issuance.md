---
name: Global Express receipt issuance
description: Product rules for individual, combined, and instant shipment receipts.
---

Global Express supports individual receipts per shipment and combined receipts for multiple shipments belonging to the same client. Shipment creation may issue its receipt immediately when the user selects the option.

**Why:** The user explicitly requested both issuance modes, same-client validation for combined receipts, and instant issuance on shipment save.

**How to apply:** Keep UI selection and server validation aligned; retain per-shipment issuance, and only create a combined receipt when every selected shipment belongs to one client.
