import { Router, type IRouter } from "express";
import { eq, and, ilike, inArray, or } from "drizzle-orm";
import { db, deliveriesTable, clientsTable, itemsTable, receiptsTable } from "@workspace/db";
import type { DeliveryLineItemRecord } from "@workspace/db";
import {
  ListDeliveriesQueryParams,
  CreateDeliveryBody,
  GetDeliveryParams,
  UpdateDeliveryParams,
  UpdateDeliveryBody,
  DeleteDeliveryParams,
  UpdateDeliveryStatusParams,
  UpdateDeliveryStatusBody,
} from "@workspace/api-zod";
import { buildReceiptValues } from "../lib/receipt-values";

const router: IRouter = Router();

function generateTrackingNumber(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `FRT-${ts}-${rand}`;
}

function calcTotal(lineItems: { quantity: number; unitPrice: number }[]): number {
  return lineItems.reduce((sum, li) => sum + li.quantity * li.unitPrice, 0);
}

function formatDelivery(d: typeof deliveriesTable.$inferSelect) {
  const lineItems = (d.lineItems as DeliveryLineItemRecord[]) ?? [];
  return {
    id: d.id,
    trackingNumber: d.trackingNumber,
    clientId: d.clientId,
    clientName: d.clientName,
    originAddress: d.originAddress,
    destinationAddress: d.destinationAddress,
    status: d.status,
    totalAmount: parseFloat(d.totalAmount ?? "0"),
    notes: d.notes ?? null,
    scheduledDate: d.scheduledDate,
    deliveredAt: d.deliveredAt ? d.deliveredAt.toISOString() : null,
    lineItems,
    createdAt: d.createdAt.toISOString(),
  };
}

router.get("/deliveries", async (req, res): Promise<void> => {
  const query = ListDeliveriesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const conditions = [];
  if (query.data.status) conditions.push(eq(deliveriesTable.status, query.data.status));
  if (query.data.clientId) conditions.push(eq(deliveriesTable.clientId, query.data.clientId));
  if (query.data.search) {
    const s = `%${query.data.search}%`;
    conditions.push(
      or(
        ilike(deliveriesTable.trackingNumber, s),
        ilike(deliveriesTable.clientName, s),
        ilike(deliveriesTable.destinationAddress, s),
      ),
    );
  }

  const results =
    conditions.length > 0
      ? await db
          .select()
          .from(deliveriesTable)
          .where(and(...conditions))
          .orderBy(deliveriesTable.createdAt)
      : await db.select().from(deliveriesTable).orderBy(deliveriesTable.createdAt);

  res.json(results.map(formatDelivery));
});

router.post("/deliveries", async (req, res): Promise<void> => {
  const parsed = CreateDeliveryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [client] = await db.select().from(clientsTable).where(eq(clientsTable.id, parsed.data.clientId));
  if (!client) {
    res.status(400).json({ error: "Client not found" });
    return;
  }

  const requestedItems = parsed.data.lineItems ?? [];
  const itemIds = [...new Set(requestedItems.map(({ itemId }) => itemId))];
  const itemRecords = itemIds.length
    ? await db.select({ id: itemsTable.id, name: itemsTable.name }).from(itemsTable).where(inArray(itemsTable.id, itemIds))
    : [];
  const itemNames = new Map(itemRecords.map((item) => [item.id, item.name]));
  if (requestedItems.some(({ itemId }) => !itemNames.has(itemId))) {
    res.status(400).json({ error: "One or more shipment items could not be found" });
    return;
  }

  const lineItems: DeliveryLineItemRecord[] = requestedItems.map((li: Pick<DeliveryLineItemRecord, "itemId" | "quantity" | "unitPrice">) => ({
    itemId: li.itemId,
    itemName: itemNames.get(li.itemId)!,
    quantity: li.quantity,
    unitPrice: li.unitPrice,
    total: li.quantity * li.unitPrice,
  }));

  const totalAmount = calcTotal(lineItems);

  const created = await db.transaction(async (tx) => {
    const [delivery] = await tx
      .insert(deliveriesTable)
      .values({
        trackingNumber: generateTrackingNumber(),
        clientId: client.id,
        clientName: client.name,
        originAddress: parsed.data.originAddress,
        destinationAddress: parsed.data.destinationAddress,
        scheduledDate: parsed.data.scheduledDate.toISOString(),
        notes: parsed.data.notes ?? null,
        lineItems,
        totalAmount: String(totalAmount),
        status: "pending",
      })
      .returning();

    if (!delivery) throw new Error("Delivery insert returned no record");
    let receiptId: number | null = null;
    if (parsed.data.issueReceipt) {
      const [receipt] = await tx.insert(receiptsTable)
        .values(buildReceiptValues([delivery], client, parsed.data.notes ?? null))
        .returning({ id: receiptsTable.id });
      if (!receipt) throw new Error("Receipt insert returned no record");
      receiptId = receipt.id;
    }
    return { delivery, receiptId };
  });

  res.status(201).json({ ...formatDelivery(created.delivery), receiptId: created.receiptId });
});

router.get("/deliveries/:id", async (req, res): Promise<void> => {
  const params = GetDeliveryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [delivery] = await db.select().from(deliveriesTable).where(eq(deliveriesTable.id, params.data.id));
  if (!delivery) {
    res.status(404).json({ error: "Delivery not found" });
    return;
  }

  res.json(formatDelivery(delivery));
});

router.patch("/deliveries/:id", async (req, res): Promise<void> => {
  const params = UpdateDeliveryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateDeliveryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (parsed.data.originAddress) updateData.originAddress = parsed.data.originAddress;
  if (parsed.data.destinationAddress) updateData.destinationAddress = parsed.data.destinationAddress;
  if (parsed.data.scheduledDate) updateData.scheduledDate = parsed.data.scheduledDate.toISOString();
  if (parsed.data.notes !== undefined) updateData.notes = parsed.data.notes;
  if (parsed.data.lineItems) {
    const lineItems: DeliveryLineItemRecord[] = parsed.data.lineItems.map((li: Pick<DeliveryLineItemRecord, "itemId" | "quantity" | "unitPrice">) => ({
      itemId: li.itemId,
      itemName: "",
      quantity: li.quantity,
      unitPrice: li.unitPrice,
      total: li.quantity * li.unitPrice,
    }));
    updateData.lineItems = lineItems;
    updateData.totalAmount = String(calcTotal(lineItems));
  }

  if (parsed.data.clientId) {
    const [client] = await db.select().from(clientsTable).where(eq(clientsTable.id, parsed.data.clientId));
    if (!client) {
      res.status(400).json({ error: "Client not found" });
      return;
    }
    updateData.clientId = client.id;
    updateData.clientName = client.name;
  }

  const [delivery] = await db
    .update(deliveriesTable)
    .set(updateData)
    .where(and(
      eq(deliveriesTable.id, params.data.id),
      eq(deliveriesTable.status, "pending"),
    ))
    .returning();

  if (!delivery) {
    const [existing] = await db
      .select({ id: deliveriesTable.id, status: deliveriesTable.status })
      .from(deliveriesTable)
      .where(eq(deliveriesTable.id, params.data.id));

    if (!existing) {
      res.status(404).json({ error: "Delivery not found" });
      return;
    }

    req.log.info(
      { deliveryId: existing.id, status: existing.status },
      "Rejected shipment detail edit after dispatch",
    );
    res.status(400).json({ error: "Shipment details can only be edited while pending" });
    return;
  }

  res.json(formatDelivery(delivery));
});

router.patch("/deliveries/:id/status", async (req, res): Promise<void> => {
  const params = UpdateDeliveryStatusParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateDeliveryStatusBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updateData: Record<string, unknown> = {
    status: parsed.data.status,
    updatedAt: new Date(),
  };

  if (parsed.data.status === "delivered") {
    updateData.deliveredAt = new Date();
  }

  const [delivery] = await db
    .update(deliveriesTable)
    .set(updateData)
    .where(eq(deliveriesTable.id, params.data.id))
    .returning();

  if (!delivery) {
    res.status(404).json({ error: "Delivery not found" });
    return;
  }

  res.json(formatDelivery(delivery));
});

router.delete("/deliveries/:id", async (req, res): Promise<void> => {
  const params = DeleteDeliveryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [delivery] = await db.delete(deliveriesTable).where(eq(deliveriesTable.id, params.data.id)).returning();
  if (!delivery) {
    res.status(404).json({ error: "Delivery not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
