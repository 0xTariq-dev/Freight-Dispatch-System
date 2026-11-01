import { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import { eq, and, inArray, or, sql, sum } from "drizzle-orm";
import { db, receiptsTable, deliveriesTable, clientsTable, shipmentReturnsTable, receiptRefundsTable, auditEventsTable } from "@workspace/db";
import type { DeliveryLineItemRecord, ShipmentReturn } from "@workspace/db";
import {
  ListReceiptsQueryParams,
  CreateReceiptBody,
  CreateBulkReceiptsBody,
  CreateReceiptRefundBody,
  GetReceiptParams,
} from "@workspace/api-zod";
import { buildReceiptValues } from "../lib/receipt-values";
import { enqueueReceiptCustomerEmail, notificationEventKey } from "../lib/customer-email";
import { calculateRefundCents, formatReceiptRefund } from "../lib/receipt-refunds";

const router: IRouter = Router();

const issuanceWindows = new Map<string, { count: number; resetAt: number }>();

function receiptIssuanceLimit(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  if (issuanceWindows.size > 2_000) {
    for (const [key, window] of issuanceWindows) {
      if (window.resetAt <= now) issuanceWindows.delete(key);
    }
  }
  const key = req.ip || "unknown";
  const current = issuanceWindows.get(key);
  const window = !current || current.resetAt <= now
    ? { count: 0, resetAt: now + 60_000 }
    : current;
  if (window.count >= 10) {
    res.setHeader("Retry-After", Math.max(1, Math.ceil((window.resetAt - now) / 1000)));
    res.status(429).json({ error: "Too many receipt requests. Try again shortly." });
    return;
  }
  window.count += 1;
  issuanceWindows.set(key, window);
  next();
}

function formatReceipt(r: typeof receiptsTable.$inferSelect, refundedAmount = 0) {
  const lineItems = (r.lineItems as DeliveryLineItemRecord[]) ?? [];
  const totalCents = Math.max(0, Math.round(Number(r.totalAmount ?? "0") * 100));
  const refundedCents = Math.min(totalCents, Math.max(0, Math.round(refundedAmount * 100)));
  return {
    id: r.id,
    receiptNumber: r.receiptNumber,
    deliveryId: r.deliveryId,
    deliveryIds: r.deliveryIds?.length ? r.deliveryIds : [r.deliveryId],
    trackingNumber: r.trackingNumber,
    clientId: r.clientId,
    clientName: r.clientName,
    clientEmail: r.clientEmail,
    clientPhone: r.clientPhone,
    clientAddress: r.clientAddress,
    lineItems,
    subtotal: parseFloat(r.subtotal ?? "0"),
    tax: parseFloat(r.tax ?? "0"),
    totalAmount: totalCents / 100,
    refundedAmount: refundedCents / 100,
    netAmount: (totalCents - refundedCents) / 100,
    status: r.status,
    paidAt: r.paidAt?.toISOString() ?? null,
    notes: r.notes ?? null,
    issuedAt: r.issuedAt.toISOString(),
  };
}

function formatShipmentReturn(record: ShipmentReturn) {
  return {
    id: record.id,
    deliveryId: record.deliveryId,
    lineItemIndex: record.lineItemIndex,
    itemId: record.itemId,
    itemName: record.itemName,
    quantity: Number(record.quantity),
    unitPrice: Number(record.unitPrice),
    subtotal: Number(record.subtotal),
    notes: record.notes,
    conditionStatus: record.conditionStatus,
    conditionReviewedAt: record.conditionReviewedAt?.toISOString() ?? null,
    conditionReviewedBy: record.conditionReviewedBy,
    conditionNotes: record.conditionNotes,
    createdAt: record.createdAt.toISOString(),
  };
}

async function getRefundedAmountsByReceipt(receiptIds: number[]) {
  if (!receiptIds.length) return new Map<number, number>();
  const rows = await db.select({
    receiptId: receiptRefundsTable.receiptId,
    total: sum(receiptRefundsTable.amount),
  }).from(receiptRefundsTable)
    .where(inArray(receiptRefundsTable.receiptId, receiptIds))
    .groupBy(receiptRefundsTable.receiptId);
  return new Map(rows.map((row) => [row.receiptId, Number(row.total ?? 0)]));
}

class ReceiptActionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

router.get("/receipts", async (req, res): Promise<void> => {
  const query = ListReceiptsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const conditions = [];
  if (query.data.clientId) conditions.push(eq(receiptsTable.clientId, query.data.clientId));
  if (query.data.deliveryId) {
    conditions.push(or(
      eq(receiptsTable.deliveryId, query.data.deliveryId),
      sql`${receiptsTable.deliveryIds} @> ARRAY[${query.data.deliveryId}]::integer[]`,
    ));
  }

  const results =
    conditions.length > 0
      ? await db
          .select()
          .from(receiptsTable)
          .where(and(...conditions))
          .orderBy(receiptsTable.issuedAt)
      : await db.select().from(receiptsTable).orderBy(receiptsTable.issuedAt);

  const refundedAmounts = await getRefundedAmountsByReceipt(results.map(({ id }) => id));
  res.json(results.map((receipt) => formatReceipt(receipt, refundedAmounts.get(receipt.id) ?? 0)));
});

router.post("/receipts", receiptIssuanceLimit, async (req, res): Promise<void> => {
  const parsed = CreateReceiptBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (!Number.isSafeInteger(parsed.data.deliveryId) || parsed.data.deliveryId < 1) {
    res.status(400).json({ error: "Invalid shipment ID" });
    return;
  }

  try {
    const result = await issueReceiptBatch([parsed.data.deliveryId], "individual", parsed.data.notes, parsed.data.taxRate, req.user?.id ?? null);
    if (result.receipts.length === 0) {
      res.status(409).json({ error: "A receipt already exists for this shipment" });
      return;
    }
    const issuedReceipt = result.receipts[0]!;
    await enqueueReceiptCustomerEmail(
      issuedReceipt.id,
      notificationEventKey("receipt_issued", issuedReceipt.id, issuedReceipt.issuedAt.getTime()),
      "Global Express receipt issued",
      `Receipt ${issuedReceipt.receiptNumber} has been issued.`,
    ).catch(() => {
      req.log.error({ receiptId: issuedReceipt.id }, "Receipt notification could not be queued");
    });
    res.status(201).json(formatReceipt(issuedReceipt));
  } catch (error) {
    const status = error instanceof ReceiptIssuanceError ? error.status : 500;
    req.log.error({ err: error, deliveryId: parsed.data.deliveryId }, "Receipt issuance failed");
    res.status(status).json({ error: status === 500 ? "Unable to issue receipt" : error instanceof Error ? error.message : "Invalid receipt request" });
  }
});

router.post("/receipts/bulk", receiptIssuanceLimit, async (req, res): Promise<void> => {
  const parsed = CreateBulkReceiptsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid receipt selection" });
    return;
  }
  if (
    parsed.data.deliveryIds.some((id) => !Number.isSafeInteger(id)) ||
    new Set(parsed.data.deliveryIds).size !== parsed.data.deliveryIds.length
  ) {
    res.status(400).json({ error: "Shipment IDs must be unique" });
    return;
  }

  try {
    const result = await issueReceiptBatch(
      parsed.data.deliveryIds,
      parsed.data.mode,
      parsed.data.notes,
      parsed.data.taxRate,
      req.user?.id ?? null,
    );
    await Promise.all(result.receipts.map((receipt) => enqueueReceiptCustomerEmail(
      receipt.id,
      notificationEventKey("receipt_issued", receipt.id, receipt.issuedAt.getTime()),
      "Global Express receipt issued",
      `Receipt ${receipt.receiptNumber} has been issued.`,
    ).catch(() => {
      req.log.error({ receiptId: receipt.id }, "Receipt notification could not be queued");
    })));
    res.status(201).json({
      receipts: result.receipts.map(formatReceipt),
      skippedDeliveryIds: result.skippedDeliveryIds,
    });
  } catch (error) {
    const status = error instanceof ReceiptIssuanceError ? error.status : 500;
    req.log.error({ err: error, selectedCount: parsed.data.deliveryIds.length }, "Bulk receipt issuance failed");
    res.status(status).json({ error: status === 500 ? "Unable to issue receipts" : error instanceof Error ? error.message : "Invalid receipt request" });
  }
});

class ReceiptIssuanceError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function issueReceiptBatch(
  deliveryIds: number[],
  mode: "individual" | "combined",
  notes?: string,
  taxRate = 0,
  actorUserId: string | null = null,
) {
  return db.transaction(async (tx) => {
    // Serialize issuance so simultaneous requests cannot create duplicate receipts.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(684251)`);
    const deliveries = await tx.select().from(deliveriesTable)
      .where(inArray(deliveriesTable.id, deliveryIds))
      .for("update");
    const byId = new Map(deliveries.map((delivery) => [delivery.id, delivery]));
    const ordered = deliveryIds.map((id) => byId.get(id));
    if (ordered.some((delivery) => !delivery)) {
      throw new ReceiptIssuanceError("One or more shipments were not found", 400);
    }
    const selected = ordered as (typeof deliveries)[number][];
    if (mode === "combined" && new Set(selected.map(({ clientId }) => clientId)).size !== 1) {
      throw new ReceiptIssuanceError("A combined receipt can only include shipments from one client", 400);
    }

    const allReceipts = await tx.select({
      deliveryId: receiptsTable.deliveryId,
      deliveryIds: receiptsTable.deliveryIds,
    }).from(receiptsTable).where(or(
      inArray(receiptsTable.deliveryId, deliveryIds),
      sql`${receiptsTable.deliveryIds} && ${deliveryIds}::integer[]`,
    ));
    const issuedIds = new Set(allReceipts.flatMap((receipt) =>
      receipt.deliveryIds?.length ? receipt.deliveryIds : [receipt.deliveryId],
    ));
    const skippedDeliveryIds = deliveryIds.filter((id) => issuedIds.has(id));
    const freshDeliveries = selected.filter((delivery) => !issuedIds.has(delivery.id));
    if (freshDeliveries.length === 0) return { receipts: [], skippedDeliveryIds };

    const clientIds = [...new Set(freshDeliveries.map(({ clientId }) => clientId))];
    const clients = await tx.select().from(clientsTable).where(inArray(clientsTable.id, clientIds));
    const clientsById = new Map(clients.map((client) => [client.id, client]));
    if (freshDeliveries.some(({ clientId }) => !clientsById.has(clientId))) {
      throw new ReceiptIssuanceError("A shipment client could not be found", 400);
    }

    const groups = mode === "combined"
      ? [freshDeliveries]
      : freshDeliveries.map((delivery) => [delivery]);
    const receipts = [];
    for (const group of groups) {
      const client = clientsById.get(group[0]!.clientId)!;
      const [receipt] = await tx.insert(receiptsTable)
        .values(buildReceiptValues(group, client, notes, taxRate))
        .returning();
      if (receipt) {
        receipts.push(receipt);
        await tx.insert(auditEventsTable).values({
          actorUserId,
          action: "receipt.issued",
          entityType: "receipt",
          entityId: receipt.id,
          entityLabel: receipt.receiptNumber,
          relatedEntityType: "shipment",
          relatedEntityId: group[0]!.id,
          relatedEntityLabel: group[0]!.trackingNumber,
          details: {
            amount: Number(receipt.totalAmount),
            shipmentCount: group.length,
            mode,
          },
        });
      }
    }
    return { receipts, skippedDeliveryIds };
  });
}

router.get("/receipts/:id", async (req, res): Promise<void> => {
  const params = GetReceiptParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [receipt] = await db.select().from(receiptsTable).where(eq(receiptsTable.id, params.data.id));
  if (!receipt) {
    res.status(404).json({ error: "Receipt not found" });
    return;
  }

  const refundedAmounts = await getRefundedAmountsByReceipt([receipt.id]);
  res.json(formatReceipt(receipt, refundedAmounts.get(receipt.id) ?? 0));
});

router.get("/receipts/:id/returns", async (req, res): Promise<void> => {
  const params = GetReceiptParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [receipt] = await db.select().from(receiptsTable)
    .where(eq(receiptsTable.id, params.data.id));
  if (!receipt) {
    res.status(404).json({ error: "Receipt not found" });
    return;
  }

  const deliveryIds = receipt.deliveryIds?.length ? receipt.deliveryIds : [receipt.deliveryId];
  const [deliveries, returns, refunds] = await Promise.all([
    db.select().from(deliveriesTable).where(inArray(deliveriesTable.id, deliveryIds)),
    db.select().from(shipmentReturnsTable)
      .where(inArray(shipmentReturnsTable.deliveryId, deliveryIds))
      .orderBy(shipmentReturnsTable.createdAt, shipmentReturnsTable.id),
    db.select().from(receiptRefundsTable)
      .where(eq(receiptRefundsTable.receiptId, receipt.id)),
  ]);
  const deliveryById = new Map(deliveries.map((delivery) => [delivery.id, delivery]));
  const refundByReturnId = new Map(refunds.map((refund) => [refund.returnId, refund]));
  res.json(returns.map((record) => {
    let refundableAmount: number | null = null;
    try {
      refundableAmount = calculateRefundCents(receipt, record, returns, deliveries) / 100;
    } catch (error) {
      req.log.warn(
        { receiptId: receipt.id, returnId: record.id, err: error },
        "Return could not be matched to a receipt line",
      );
    }
    const refund = refundByReturnId.get(record.id);
    return {
      ...formatShipmentReturn(record),
      trackingNumber: deliveryById.get(record.deliveryId)?.trackingNumber ?? "—",
      refundableAmount,
      refund: refund ? formatReceiptRefund(refund) : null,
    };
  }));
});

router.post("/receipts/:id/mark-paid", receiptIssuanceLimit, async (req, res): Promise<void> => {
  const params = GetReceiptParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  try {
    const receipt = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(receiptsTable)
        .where(eq(receiptsTable.id, params.data.id))
        .for("update");
      if (!existing) throw new ReceiptActionError("Receipt not found", 404);
      if (existing.status !== "issued") {
        throw new ReceiptActionError("Only an issued receipt can be marked paid", 409);
      }
      if (Number(existing.totalAmount) <= 0) {
        throw new ReceiptActionError("A zero-value receipt cannot be marked paid", 409);
      }
      const paidAt = new Date();
      const [updated] = await tx.update(receiptsTable)
        .set({ status: "paid", paidAt })
        .where(eq(receiptsTable.id, existing.id))
        .returning();
      if (!updated) throw new Error("Receipt payment update returned no record");
      await tx.insert(auditEventsTable).values({
        actorUserId: req.user?.id ?? null,
        action: "receipt.paid",
        entityType: "receipt",
        entityId: updated.id,
        entityLabel: updated.receiptNumber,
        relatedEntityType: "shipment",
        relatedEntityId: updated.deliveryId,
        relatedEntityLabel: updated.trackingNumber,
        details: {
          fromStatus: existing.status,
          toStatus: updated.status,
          amount: Number(updated.totalAmount),
        },
      });
      return updated;
    });
    await enqueueReceiptCustomerEmail(
      receipt.id,
      notificationEventKey("receipt_paid", receipt.id, receipt.paidAt?.getTime() ?? Date.now()),
      "Global Express receipt payment update",
      `Receipt ${receipt.receiptNumber} is marked paid.`,
    ).catch(() => {
      req.log.error({ receiptId: receipt.id }, "Receipt payment notification could not be queued");
    });
    res.json(formatReceipt(receipt));
  } catch (error) {
    const status = error instanceof ReceiptActionError ? error.status : 500;
    req.log.error({ err: error, receiptId: params.data.id }, "Receipt payment status update failed");
    res.status(status).json({
      error: status === 500
        ? "Unable to update receipt status"
        : error instanceof Error ? error.message : "Invalid receipt action",
    });
  }
});

router.post("/receipts/:id/refunds", receiptIssuanceLimit, async (req, res): Promise<void> => {
  const params = GetReceiptParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateReceiptRefundBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const refund = await db.transaction(async (tx) => {
      const [receipt] = await tx.select().from(receiptsTable)
        .where(eq(receiptsTable.id, params.data.id))
        .for("update");
      if (!receipt) throw new ReceiptActionError("Receipt not found", 404);
      if (receipt.status !== "paid" && receipt.status !== "refund_partial") {
        throw new ReceiptActionError("Only paid receipts can be refunded", 409);
      }

      const [returned] = await tx.select().from(shipmentReturnsTable)
        .where(eq(shipmentReturnsTable.id, parsed.data.returnId));
      const deliveryIds = receipt.deliveryIds?.length ? receipt.deliveryIds : [receipt.deliveryId];
      if (!returned || !deliveryIds.includes(returned.deliveryId)) {
        throw new ReceiptActionError("This return does not belong to the receipt", 409);
      }
      if (returned.conditionStatus !== "approved") {
        throw new ReceiptActionError("Return condition must be approved before refunding", 409);
      }

      const [existingRefund] = await tx.select({ id: receiptRefundsTable.id })
        .from(receiptRefundsTable)
        .where(eq(receiptRefundsTable.returnId, returned.id));
      if (existingRefund) {
        throw new ReceiptActionError("This return has already been refunded", 409);
      }

      const [deliveries, returns, refundedTotal] = await Promise.all([
        tx.select().from(deliveriesTable).where(inArray(deliveriesTable.id, deliveryIds)),
        tx.select().from(shipmentReturnsTable)
          .where(inArray(shipmentReturnsTable.deliveryId, deliveryIds))
          .orderBy(shipmentReturnsTable.id),
        tx.select({ total: sum(receiptRefundsTable.amount) })
          .from(receiptRefundsTable)
          .where(eq(receiptRefundsTable.receiptId, receipt.id)),
      ]);
      let amountCents: number;
      try {
        amountCents = calculateRefundCents(receipt, returned, returns, deliveries);
      } catch (error) {
        throw new ReceiptActionError(
          error instanceof Error ? error.message : "Unable to calculate this refund",
          409,
        );
      }
      const totalRefundedCents = Math.round(Number(refundedTotal[0]?.total ?? 0) * 100);
      const receiptTotalCents = Math.round(Number(receipt.totalAmount) * 100);
      if (amountCents < 0 || totalRefundedCents + amountCents > receiptTotalCents) {
        throw new ReceiptActionError("This return would exceed the receipt's refundable balance", 409);
      }

      const [created] = await tx.insert(receiptRefundsTable).values({
        receiptId: receipt.id,
        returnId: returned.id,
        amount: (amountCents / 100).toFixed(2),
        notes: parsed.data.notes ?? null,
      }).onConflictDoNothing({ target: receiptRefundsTable.returnId }).returning();
      if (!created) {
        throw new ReceiptActionError("This return has already been refunded", 409);
      }

      const nextRefundedCents = totalRefundedCents + amountCents;
      const status = nextRefundedCents >= receiptTotalCents
        ? "refund_full"
        : nextRefundedCents > 0 ? "refund_partial" : "paid";
      await tx.update(receiptsTable).set({ status }).where(eq(receiptsTable.id, receipt.id));
      await tx.insert(auditEventsTable).values({
        actorUserId: req.user?.id ?? null,
        action: "receipt.refunded",
        entityType: "receipt",
        entityId: receipt.id,
        entityLabel: receipt.receiptNumber,
        relatedEntityType: "return",
        relatedEntityId: returned.id,
        relatedEntityLabel: `Return ${returned.id}`,
        details: {
          amount: amountCents / 100,
          receiptStatus: status,
          returnId: returned.id,
        },
      });
      return created;
    });
    await enqueueReceiptCustomerEmail(
      refund.receiptId,
      notificationEventKey("receipt_refund", refund.receiptId, refund.id),
      "Global Express refund update",
      "A refund has been recorded for your receipt. Sign in to the customer portal to review its status.",
    ).catch(() => {
      req.log.error({ receiptId: refund.receiptId }, "Receipt refund notification could not be queued");
    });
    res.status(201).json(formatReceiptRefund(refund));
  } catch (error) {
    const status = error instanceof ReceiptActionError ? error.status : 500;
    req.log.error(
      { err: error, receiptId: params.data.id, returnId: parsed.data.returnId },
      "Receipt refund recording failed",
    );
    res.status(status).json({
      error: status === 500
        ? "Unable to record this refund"
        : error instanceof Error ? error.message : "Invalid refund request",
    });
  }
});

export default router;
