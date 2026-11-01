import { Router, type IRouter, type NextFunction, type Request, type Response } from "express";
import { eq, and, ilike, inArray, or, sum, sql } from "drizzle-orm";
import { db, deliveriesTable, clientsTable, itemsTable, receiptsTable, shipmentReturnsTable, usersTable, auditEventsTable, deliveryMilestonesTable, deliveryProofsTable } from "@workspace/db";
import type { DeliveryLineItemRecord, ShipmentReturn } from "@workspace/db";
import {
  ListDeliveriesQueryParams,
  CreateDeliveryBody,
  CreateDeliveryReturnBody,
  GetDeliveryParams,
  UpdateDeliveryParams,
  UpdateDeliveryBody,
  CancelDeliveryParams,
  ReviewShipmentReturnConditionParams,
  ReviewShipmentReturnConditionBody,
  UpdateDeliveryStatusParams,
  UpdateDeliveryStatusBody,
} from "@workspace/api-zod";
import { buildReceiptValues } from "../lib/receipt-values";
import { enqueueShipmentCustomerEmail, notificationEventKey } from "../lib/customer-email";

const router: IRouter = Router();
const returnWriteWindows = new Map<string, { count: number; resetAt: number }>();

function returnWriteRateLimit(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  if (returnWriteWindows.size > 2_000) {
    for (const [key, window] of returnWriteWindows) {
      if (window.resetAt <= now) returnWriteWindows.delete(key);
    }
  }
  const key = req.ip || "unknown";
  const current = returnWriteWindows.get(key);
  const window = !current || current.resetAt <= now
    ? { count: 0, resetAt: now + 60_000 }
    : current;
  if (window.count >= 20) {
    res.setHeader("Retry-After", Math.max(1, Math.ceil((window.resetAt - now) / 1000)));
    res.status(429).json({ error: "Too many return requests. Try again shortly." });
    return;
  }
  window.count += 1;
  returnWriteWindows.set(key, window);
  next();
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

class ShipmentReturnError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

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
    assignedDriverId: d.assignedDriverId ?? null,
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
    await tx.insert(deliveryMilestonesTable).values({
      deliveryId: delivery.id,
      milestoneKey: "shipment_created",
      actorUserId: req.user?.id ?? null,
      occurredAt: delivery.createdAt,
    });
    await tx.insert(auditEventsTable).values({
      actorUserId: req.user?.id ?? null,
      action: "shipment.created",
      entityType: "shipment",
      entityId: delivery.id,
      entityLabel: delivery.trackingNumber,
      details: { status: delivery.status, amount: Number(delivery.totalAmount) },
    });
    let receiptId: number | null = null;
    if (parsed.data.issueReceipt) {
      const [receipt] = await tx.insert(receiptsTable)
        .values(buildReceiptValues([delivery], client, parsed.data.notes ?? null))
        .returning();
      if (!receipt) throw new Error("Receipt insert returned no record");
      receiptId = receipt.id;
      await tx.insert(auditEventsTable).values({
        actorUserId: req.user?.id ?? null,
        action: "receipt.issued",
        entityType: "receipt",
        entityId: receipt.id,
        entityLabel: receipt.receiptNumber,
        relatedEntityType: "shipment",
        relatedEntityId: delivery.id,
        relatedEntityLabel: delivery.trackingNumber,
        details: { amount: Number(receipt.totalAmount), shipmentCount: 1, mode: "individual" },
      });
    }
    return { delivery, receiptId };
  });

  res.status(201).json({ ...formatDelivery(created.delivery), receiptId: created.receiptId });
});

router.get("/deliveries/:id/returns", async (req, res): Promise<void> => {
  const params = GetDeliveryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [delivery] = await db.select({ id: deliveriesTable.id })
    .from(deliveriesTable)
    .where(eq(deliveriesTable.id, params.data.id));
  if (!delivery) {
    res.status(404).json({ error: "Shipment not found" });
    return;
  }
  const records = await db.select().from(shipmentReturnsTable)
    .where(eq(shipmentReturnsTable.deliveryId, params.data.id))
    .orderBy(shipmentReturnsTable.createdAt, shipmentReturnsTable.id);
  res.json(records.map(formatShipmentReturn));
});

router.post("/deliveries/:id/returns", returnWriteRateLimit, async (req, res): Promise<void> => {
  const params = GetDeliveryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateDeliveryReturnBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  try {
    const created = await db.transaction(async (tx) => {
      const [delivery] = await tx.select().from(deliveriesTable)
        .where(eq(deliveriesTable.id, params.data.id))
        .for("update");
      if (!delivery) throw new ShipmentReturnError("Shipment not found", 404);
      if (delivery.status !== "delivered") {
        throw new ShipmentReturnError("Items can only be returned after delivery", 409);
      }

      const lineItems = (delivery.lineItems as DeliveryLineItemRecord[]) ?? [];
      const line = lineItems[parsed.data.lineItemIndex];
      if (!line || !Number.isFinite(line.quantity) || line.quantity <= 0) {
        throw new ShipmentReturnError("Shipment item line not found", 400);
      }

      const [returnedTotal] = await tx.select({
        quantity: sum(shipmentReturnsTable.quantity),
      }).from(shipmentReturnsTable).where(and(
        eq(shipmentReturnsTable.deliveryId, delivery.id),
        eq(shipmentReturnsTable.lineItemIndex, parsed.data.lineItemIndex),
      ));
      const alreadyReturned = Number(returnedTotal?.quantity ?? 0);
      const requestedQuantity = Math.round((Number(line.quantity) - alreadyReturned) * 1_000) / 1_000;
      if (requestedQuantity <= 0.000001) {
        throw new ShipmentReturnError("This shipment item has already been returned", 409);
      }

      const unitPrice = Number(line.unitPrice);
      const subtotal = Math.round(requestedQuantity * unitPrice * 100) / 100;
      const [record] = await tx.insert(shipmentReturnsTable).values({
        deliveryId: delivery.id,
        lineItemIndex: parsed.data.lineItemIndex,
        itemId: line.itemId,
        itemName: line.itemName,
        quantity: String(requestedQuantity),
        unitPrice: String(unitPrice),
        subtotal: String(subtotal),
        notes: parsed.data.notes ?? null,
      }).returning();
      if (!record) throw new Error("Return record insert returned no record");
      await tx.insert(auditEventsTable).values({
        actorUserId: req.user?.id ?? null,
        action: "return.recorded",
        entityType: "return",
        entityId: record.id,
        entityLabel: record.itemName,
        relatedEntityType: "shipment",
        relatedEntityId: delivery.id,
        relatedEntityLabel: delivery.trackingNumber,
        details: {
          quantity: requestedQuantity,
          amount: subtotal,
          conditionStatus: "pending_inspection",
        },
      });
      return record;
    });
    res.status(201).json(formatShipmentReturn(created));
  } catch (error) {
    const status = error instanceof ShipmentReturnError ? error.status : 500;
    req.log.error({ err: error, deliveryId: params.data.id }, "Shipment return recording failed");
    res.status(status).json({
      error: status === 500
        ? "Unable to record this return"
        : error instanceof Error ? error.message : "Invalid return request",
    });
  }
});

router.patch("/deliveries/:id/returns/:returnId/condition", returnWriteRateLimit, async (req, res): Promise<void> => {
  const params = ReviewShipmentReturnConditionParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = ReviewShipmentReturnConditionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const [user] = await db.select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, userId));
  if (user?.role !== "admin") {
    res.status(403).json({ error: "Admin approval is required" });
    return;
  }

  try {
    const reviewed = await db.transaction(async (tx) => {
      const [record] = await tx.select().from(shipmentReturnsTable)
        .where(and(
          eq(shipmentReturnsTable.id, params.data.returnId),
          eq(shipmentReturnsTable.deliveryId, params.data.id),
        ))
        .for("update");
      if (!record) throw new ShipmentReturnError("Return not found", 404);
      if (record.conditionStatus !== "pending_inspection") {
        throw new ShipmentReturnError("This return has already been reviewed", 409);
      }
      const [updated] = await tx.update(shipmentReturnsTable)
        .set({
          conditionStatus: parsed.data.conditionStatus,
          conditionReviewedAt: new Date(),
          conditionReviewedBy: userId,
          conditionNotes: parsed.data.conditionNotes?.trim() || null,
        })
        .where(eq(shipmentReturnsTable.id, record.id))
        .returning();
      if (!updated) throw new Error("Return review update returned no record");
      await tx.insert(auditEventsTable).values({
        actorUserId: userId,
        action: "return.condition_reviewed",
        entityType: "return",
        entityId: updated.id,
        entityLabel: updated.itemName,
        relatedEntityType: "shipment",
        relatedEntityId: params.data.id,
        relatedEntityLabel: (await tx.select({ trackingNumber: deliveriesTable.trackingNumber })
          .from(deliveriesTable)
          .where(eq(deliveriesTable.id, params.data.id))
          .limit(1))[0]?.trackingNumber ?? `Shipment ${params.data.id}`,
        details: {
          fromCondition: record.conditionStatus,
          toCondition: updated.conditionStatus,
        },
      });
      return updated;
    });
    res.json(formatShipmentReturn(reviewed));
  } catch (error) {
    const status = error instanceof ShipmentReturnError ? error.status : 500;
    req.log.error(
      { err: error, deliveryId: params.data.id, returnId: params.data.returnId },
      "Shipment return condition review failed",
    );
    res.status(status).json({
      error: status === 500
        ? "Unable to review return condition"
        : error instanceof Error ? error.message : "Invalid return review",
    });
  }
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

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(deliveriesTable)
      .where(eq(deliveriesTable.id, params.data.id))
      .for("update");
    if (!existing) return { kind: "not-found" as const };
    if (existing.status !== "pending") {
      return { kind: "not-editable" as const, status: existing.status };
    }

    const [delivery] = await tx.update(deliveriesTable)
      .set(updateData)
      .where(and(
        eq(deliveriesTable.id, params.data.id),
        eq(deliveriesTable.status, "pending"),
      ))
      .returning();
    if (!delivery) return { kind: "not-editable" as const, status: existing.status };

    const changedFields = Object.entries(parsed.data)
      .filter(([, value]) => value !== undefined)
      .map(([field]) => field);
    if (changedFields.length) {
      await tx.insert(auditEventsTable).values({
        actorUserId: req.user?.id ?? null,
        action: "shipment.updated",
        entityType: "shipment",
        entityId: delivery.id,
        entityLabel: delivery.trackingNumber,
        details: {
          changedFields,
          previousAmount: Number(existing.totalAmount),
          amount: Number(delivery.totalAmount),
        },
      });
    }
    return { kind: "updated" as const, delivery };
  });

  if (result.kind === "not-found") {
    res.status(404).json({ error: "Delivery not found" });
    return;
  }
  if (result.kind === "not-editable") {
    req.log.info(
      { deliveryId: params.data.id, status: result.status },
      "Rejected shipment detail edit after dispatch",
    );
    res.status(400).json({ error: "Shipment details can only be edited while pending" });
    return;
  }

  res.json(formatDelivery(result.delivery));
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

  try {
    const delivery = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(deliveriesTable)
        .where(eq(deliveriesTable.id, params.data.id))
        .for("update");
      if (!existing) return null;

      if (parsed.data.status === "delivered") {
        const [proof] = await tx.select({ id: deliveryProofsTable.id })
          .from(deliveryProofsTable)
          .where(eq(deliveryProofsTable.deliveryId, existing.id))
          .limit(1);
        if (!proof) {
          throw new ShipmentReturnError("Proof of delivery is required before marking a shipment delivered", 409);
        }
      }

      const [existingReturn] = await tx.select({ id: shipmentReturnsTable.id })
        .from(shipmentReturnsTable)
        .where(eq(shipmentReturnsTable.deliveryId, params.data.id))
        .limit(1);
      if (existingReturn && parsed.data.status !== "delivered") {
        throw new ShipmentReturnError("A shipment with recorded returns must remain delivered", 409);
      }
      if (parsed.data.status === "cancelled") {
        if (existing.status !== "pending" && existing.status !== "in_transit") {
          throw new ShipmentReturnError("Only pending or in-transit shipments can be cancelled", 409);
        }
        const [existingReceipt] = await tx.select({ id: receiptsTable.id })
          .from(receiptsTable)
          .where(or(
            eq(receiptsTable.deliveryId, params.data.id),
            sql`${receiptsTable.deliveryIds} @> ARRAY[${params.data.id}]::integer[]`,
          ))
          .limit(1);
        if (existingReceipt) {
          throw new ShipmentReturnError("A shipment with a receipt cannot be cancelled", 409);
        }
      }

      const updateData: Record<string, unknown> = {
        status: parsed.data.status,
        updatedAt: new Date(),
      };
      if (parsed.data.status === "delivered") updateData.deliveredAt = new Date();
      const [updated] = await tx.update(deliveriesTable)
        .set(updateData)
        .where(eq(deliveriesTable.id, params.data.id))
        .returning();
      if (updated && updated.status === "in_transit" && existing.status !== "in_transit") {
        const [pickup] = await tx.select({ id: deliveryMilestonesTable.id })
          .from(deliveryMilestonesTable)
          .where(and(
            eq(deliveryMilestonesTable.deliveryId, updated.id),
            eq(deliveryMilestonesTable.milestoneKey, "picked_up"),
          )).limit(1);
        if (!pickup) {
          await tx.insert(deliveryMilestonesTable).values({
            deliveryId: updated.id,
            milestoneKey: "picked_up",
            notes: "Recorded when shipment status moved to in transit",
            actorUserId: req.user?.id ?? null,
          });
        }
      }
      if (updated && updated.status === "delivered" && existing.status !== "delivered") {
        await tx.insert(deliveryMilestonesTable).values({
          deliveryId: updated.id,
          milestoneKey: "delivered",
          notes: "Delivered with proof of delivery",
          actorUserId: req.user?.id ?? null,
        });
      }
      if (updated && existing.status !== updated.status) {
        await tx.insert(auditEventsTable).values({
          actorUserId: req.user?.id ?? null,
          action: updated.status === "cancelled" ? "shipment.cancelled" : "shipment.status_changed",
          entityType: "shipment",
          entityId: updated.id,
          entityLabel: updated.trackingNumber,
          details: { fromStatus: existing.status, toStatus: updated.status },
        });
      }
      return updated ?? null;
    });
    if (!delivery) {
      res.status(404).json({ error: "Delivery not found" });
      return;
    }
    if (delivery.status === "delivered" && delivery.deliveredAt) {
      await enqueueShipmentCustomerEmail(
        delivery.id,
        notificationEventKey("shipment_delivered", delivery.id, "v1"),
        "Global Express shipment delivered",
        "Your shipment has been marked delivered.",
      ).catch(() => {
        req.log.error({ deliveryId: delivery.id }, "Delivery notification could not be queued");
      });
    }
    res.json(formatDelivery(delivery));
  } catch (error) {
    const status = error instanceof ShipmentReturnError ? error.status : 500;
    req.log.error({ err: error, deliveryId: params.data.id }, "Shipment status update failed");
    res.status(status).json({
      error: status === 500
        ? "Unable to update shipment status"
        : error instanceof Error ? error.message : "Invalid status update",
    });
  }
});

router.delete("/deliveries/:id", async (req, res): Promise<void> => {
  const params = CancelDeliveryParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    const cancelled = await db.transaction(async (tx) => {
      const [existing] = await tx.select()
      .from(deliveriesTable)
      .where(eq(deliveriesTable.id, params.data.id))
      .for("update");
      if (!existing) throw new ShipmentReturnError("Delivery not found", 404);
      if (existing.status !== "pending" && existing.status !== "in_transit") {
        throw new ShipmentReturnError("Only pending or in-transit shipments can be cancelled", 409);
      }
      const [recordedReturn] = await tx.select({ id: shipmentReturnsTable.id })
        .from(shipmentReturnsTable)
        .where(eq(shipmentReturnsTable.deliveryId, params.data.id))
        .limit(1);
      if (recordedReturn) {
        throw new ShipmentReturnError("A shipment with recorded returns cannot be cancelled", 409);
      }
      const [issuedReceipt] = await tx.select({ id: receiptsTable.id })
        .from(receiptsTable)
        .where(or(
          eq(receiptsTable.deliveryId, params.data.id),
          sql`${receiptsTable.deliveryIds} @> ARRAY[${params.data.id}]::integer[]`,
        ))
        .limit(1);
      if (issuedReceipt) {
        throw new ShipmentReturnError("A shipment with a receipt cannot be cancelled", 409);
      }
      const [updated] = await tx.update(deliveriesTable)
        .set({ status: "cancelled", updatedAt: new Date() })
        .where(eq(deliveriesTable.id, params.data.id))
        .returning();
      if (!updated) throw new Error("Shipment cancellation update returned no record");
      await tx.insert(auditEventsTable).values({
        actorUserId: req.user?.id ?? null,
        action: "shipment.cancelled",
        entityType: "shipment",
        entityId: updated.id,
        entityLabel: updated.trackingNumber,
        details: { fromStatus: existing.status, toStatus: "cancelled" },
      });
      return updated;
    });
    res.json(formatDelivery(cancelled));
  } catch (error) {
    const status = error instanceof ShipmentReturnError ? error.status : 500;
    req.log.error({ err: error, deliveryId: params.data.id }, "Shipment cancellation failed");
    res.status(status).json({
      error: status === 500
        ? "Unable to cancel shipment"
        : error instanceof Error ? error.message : "Invalid cancellation",
    });
  }
});

export default router;
