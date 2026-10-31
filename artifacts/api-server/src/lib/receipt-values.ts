import { randomUUID } from "node:crypto";
import type { DeliveryLineItemRecord } from "@workspace/db";
import type { clientsTable, deliveriesTable } from "@workspace/db";

type DeliveryRecord = typeof deliveriesTable.$inferSelect;
type ClientRecord = typeof clientsTable.$inferSelect;

export function buildReceiptValues(
  deliveries: DeliveryRecord[],
  client: ClientRecord,
  notes?: string | null,
  taxRate = 0,
) {
  const lineItems = deliveries.flatMap((delivery) =>
    ((delivery.lineItems as DeliveryLineItemRecord[]) ?? []).map((line, sourceLineItemIndex) => ({
      ...line,
      sourceDeliveryId: delivery.id,
      sourceLineItemIndex,
    })),
  );
  const subtotal = deliveries.reduce(
    (sum, delivery) => sum + Number(delivery.totalAmount ?? 0),
    0,
  );
  const tax = Math.round(subtotal * taxRate * 100) / 100;

  return {
    receiptNumber: `RCP-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`,
    deliveryId: deliveries[0]!.id,
    deliveryIds: deliveries.map(({ id }) => id),
    trackingNumber: deliveries.map(({ trackingNumber }) => trackingNumber).join(", "),
    clientId: client.id,
    clientName: client.name,
    clientEmail: client.email,
    clientPhone: client.phone,
    clientAddress: client.address,
    lineItems,
    subtotal: String(subtotal),
    tax: String(tax),
    totalAmount: String(subtotal + tax),
    notes: notes ?? null,
  };
}
