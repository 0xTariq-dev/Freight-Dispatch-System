import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, receiptsTable, deliveriesTable, clientsTable } from "@workspace/db";
import type { DeliveryLineItemRecord } from "@workspace/db";
import {
  ListReceiptsQueryParams,
  CreateReceiptBody,
  GetReceiptParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function generateReceiptNumber(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `RCP-${ts}-${rand}`;
}

function formatReceipt(r: typeof receiptsTable.$inferSelect) {
  const lineItems = (r.lineItems as DeliveryLineItemRecord[]) ?? [];
  return {
    id: r.id,
    receiptNumber: r.receiptNumber,
    deliveryId: r.deliveryId,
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
  if (query.data.deliveryId) conditions.push(eq(receiptsTable.deliveryId, query.data.deliveryId));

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

router.post("/receipts", async (req, res): Promise<void> => {
  const parsed = CreateReceiptBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [delivery] = await db.select().from(deliveriesTable).where(eq(deliveriesTable.id, parsed.data.deliveryId));
  if (!delivery) {
    res.status(400).json({ error: "Delivery not found" });
    return;
  }

  const [client] = await db.select().from(clientsTable).where(eq(clientsTable.id, delivery.clientId));
  if (!client) {
    res.status(400).json({ error: "Client not found" });
    return;
  }

  const lineItems = (delivery.lineItems as DeliveryLineItemRecord[]) ?? [];
  const subtotal = parseFloat(delivery.totalAmount ?? "0");
  const taxRate = parsed.data.taxRate ?? 0;
  const tax = Math.round(subtotal * taxRate * 100) / 100;
  const totalAmount = subtotal + tax;

  const [receipt] = await db
    .insert(receiptsTable)
    .values({
      receiptNumber: generateReceiptNumber(),
      deliveryId: delivery.id,
      trackingNumber: delivery.trackingNumber,
      clientId: client.id,
      clientName: client.name,
      clientEmail: client.email,
      clientPhone: client.phone,
      clientAddress: client.address,
      lineItems,
      subtotal: String(subtotal),
      tax: String(tax),
      totalAmount: String(totalAmount),
      notes: parsed.data.notes ?? null,
    })
    .returning();

  res.status(201).json(formatReceipt(receipt));
});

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
