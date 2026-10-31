---
name: Global Express receipt issuance
description: Product rules for shipment receipts, item returns, and refunds.
---

Global Express supports individual receipts per shipment and combined receipts for multiple shipments belonging to the same client. Shipment creation may issue its receipt immediately when the user selects the option. Receipt status moves from Issued to Paid only; refund states are derived from actual refund records.

Returns are recorded against individual shipment item lines for the full remaining quantity; partial-quantity returns are not allowed. A return starts in pending inspection and only an admin may approve or reject its condition. Only approved returns can be refunded; refunds remain separate actions linked to both a receipt and a recorded return. Refunds reduce net revenue in the shipment's delivered month.

Shipments are soft-cancelled only while pending or in transit and only when no receipt or return exists; cancellation preserves the shipment record.

**Why:** The user explicitly chose full-quantity returns, admin-only condition review, no Paid-to-Issued reversal, net revenue after refunds, and cancellation only before receipt issuance.

**How to apply:** Keep UI and server validation aligned; allow individual issuance or same-client combined receipts, and base every refund on an approved return record.
