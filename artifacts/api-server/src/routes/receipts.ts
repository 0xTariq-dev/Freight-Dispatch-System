import { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import { eq, and, inArray, or, sql } from "drizzle-orm";
import { db, receiptsTable, deliveriesTable, clientsTable } from "@workspace/db";
import type { DeliveryLineItemRecord } from "@workspace/db";
import {
  ListReceiptsQueryParams,
  CreateReceiptBody,
  CreateBulkReceiptsBody,
  GetReceiptParams,
} from "@workspace/api-zod";
import { buildReceiptValues } from "../lib/receipt-values";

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

function formatReceipt(r: typeof receiptsTable.$inferSelect) {
  const lineItems = (r.lineItems as DeliveryLineItemRecord[]) ?? [];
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
    totalAmount: parseFloat(r.totalAmount ?? "0"),
    notes: r.notes ?? null,
    issuedAt: r.issuedAt.toISOString(),
  };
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

  res.json(results.map(formatReceipt));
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
    const result = await issueReceiptBatch([parsed.data.deliveryId], "individual", parsed.data.notes, parsed.data.taxRate);
    if (result.receipts.length === 0) {
      res.status(409).json({ error: "A receipt already exists for this shipment" });
      return;
    }
    res.status(201).json(formatReceipt(result.receipts[0]!));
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
    );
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
) {
  return db.transaction(async (tx) => {
    // Serialize issuance so simultaneous requests cannot create duplicate receipts.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(684251)`);
    const deliveries = await tx.select().from(deliveriesTable).where(inArray(deliveriesTable.id, deliveryIds));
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
      if (receipt) receipts.push(receipt);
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

  res.json(formatReceipt(receipt));
});

export default router;
