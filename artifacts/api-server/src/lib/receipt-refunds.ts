import type {
  DeliveryLineItemRecord,
  Receipt,
  ShipmentReturn,
  Delivery,
} from "@workspace/db";

type ReceiptLine = DeliveryLineItemRecord & {
  sourceDeliveryId?: number;
  sourceLineItemIndex?: number;
};

function cents(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

function allocateCents(totalCents: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const totalWeight = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
  if (totalWeight <= 0) return weights.map(() => 0);

  const shares = weights.map((weight, index) => {
    const exact = totalCents * Math.max(0, weight) / totalWeight;
    return { index, cents: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  let remaining = totalCents - shares.reduce((sum, share) => sum + share.cents, 0);
  shares.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (let index = 0; index < shares.length && remaining > 0; index += 1, remaining -= 1) {
    shares[index]!.cents += 1;
  }
  const result = Array.from({ length: weights.length }, () => 0);
  for (const share of shares) result[share.index] = share.cents;
  return result;
}

export function resolveReceiptLineIndex(
  receipt: Receipt,
  returned: ShipmentReturn,
  deliveries: Delivery[],
): number {
  const lines = (receipt.lineItems as ReceiptLine[]) ?? [];
  const explicitIndex = lines.findIndex((line) =>
    line.sourceDeliveryId === returned.deliveryId &&
    line.sourceLineItemIndex === returned.lineItemIndex,
  );
  if (explicitIndex >= 0) return explicitIndex;

  const receiptDeliveryIds = receipt.deliveryIds?.length
    ? receipt.deliveryIds
    : [receipt.deliveryId];
  const deliveriesById = new Map(deliveries.map((delivery) => [delivery.id, delivery]));
  let offset = 0;
  for (const deliveryId of receiptDeliveryIds) {
    const delivery = deliveriesById.get(deliveryId);
    if (!delivery) continue;
    if (deliveryId === returned.deliveryId) {
      const candidateIndex = offset + returned.lineItemIndex;
      if (lines[candidateIndex]?.itemId === returned.itemId) return candidateIndex;
      if (receiptDeliveryIds.length === 1 && lines[returned.lineItemIndex]?.itemId === returned.itemId) {
        return returned.lineItemIndex;
      }
    }
    offset += ((delivery.lineItems as DeliveryLineItemRecord[]) ?? []).length;
  }

  const matchingIndexes = lines.flatMap((line, index) =>
    line.itemId === returned.itemId &&
    cents(line.unitPrice) === cents(returned.unitPrice)
      ? [index]
      : [],
  );
  if (matchingIndexes.length === 1) return matchingIndexes[0]!;
  throw new Error("Could not match the returned shipment line to a receipt snapshot");
}

export function calculateRefundCents(
  receipt: Receipt,
  returned: ShipmentReturn,
  returnsForReceipt: ShipmentReturn[],
  deliveries: Delivery[],
): number {
  const lines = (receipt.lineItems as ReceiptLine[]) ?? [];
  const targetIndex = resolveReceiptLineIndex(receipt, returned, deliveries);
  const targetLine = lines[targetIndex];
  if (!targetLine || targetLine.quantity <= 0) {
    throw new Error("The receipt line has no refundable quantity");
  }

  const lineBaseCents = allocateCents(
    cents(receipt.subtotal),
    lines.map((line) => Number(line.total ?? line.quantity * line.unitPrice)),
  );
  const lineTaxCents = allocateCents(
    cents(receipt.tax),
    lineBaseCents,
  );

  const priorQuantity = returnsForReceipt
    .filter((entry) =>
      entry.id < returned.id &&
      entry.deliveryId === returned.deliveryId &&
      entry.lineItemIndex === returned.lineItemIndex,
    )
    .reduce((sum, entry) => sum + Number(entry.quantity), 0);
  const returnedQuantity = Number(returned.quantity);
  const quantityAfter = priorQuantity + returnedQuantity;
  if (quantityAfter > targetLine.quantity) {
    throw new Error("Returned quantity exceeds the receipt line quantity");
  }

  const cumulativeShare = (total: number, quantity: number) =>
    Math.round(total * quantity / targetLine.quantity);
  const baseRefund = cumulativeShare(lineBaseCents[targetIndex]!, quantityAfter) -
    cumulativeShare(lineBaseCents[targetIndex]!, priorQuantity);
  const taxRefund = cumulativeShare(lineTaxCents[targetIndex]!, quantityAfter) -
    cumulativeShare(lineTaxCents[targetIndex]!, priorQuantity);
  return baseRefund + taxRefund;
}

export function formatReceiptRefund(refund: {
  id: number;
  receiptId: number;
  returnId: number;
  amount: string | number;
  notes: string | null;
  createdAt: Date;
}) {
  return {
    id: refund.id,
    receiptId: refund.receiptId,
    returnId: refund.returnId,
    amount: Number(refund.amount),
    notes: refund.notes,
    createdAt: refund.createdAt.toISOString(),
  };
}
