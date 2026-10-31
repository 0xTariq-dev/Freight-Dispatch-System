---
name: Global Express receipt issuance
description: Product rules for shipment receipts, item returns, and refunds.
---

Global Express supports individual receipts per shipment and combined receipts for multiple shipments belonging to the same client. Shipment creation may issue its receipt immediately when the user selects the option.

Returns are recorded against individual shipment item lines, may cover partial quantities, and must not exceed the shipped quantity. Refunds are separate actions linked to a receipt and a recorded return; they are not entered as free-form amounts. Receipt status distinguishes issued, paid, partial refund, and full refund.

**Why:** The user explicitly requested same-client combined receipts, instant issuance on save, partial item returns, and refunds tied to returns.

**How to apply:** Keep UI selection and server validation aligned; retain per-shipment issuance, only combine one client's shipments, and base every refund on a return record.
