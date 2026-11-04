import { and, eq, inArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import {
  deletePrivateR2Object,
  putPrivateR2Object,
  R2StorageNotConfiguredError,
} from "@workspace/cloudflare-r2";
import {
  auditEventsTable,
  clientsTable,
  db,
  deliveriesTable,
  deliveryFailuresTable,
  deliveryMilestonesTable,
  deliveryProofsTable,
  usersTable,
} from "@workspace/db";
import { enqueueCustomerNotification, notificationEventKey } from "../lib/customer-email";
import { userHasPermission } from "../lib/access-control";

const router: IRouter = Router();
const shipmentIdSchema = z.coerce.number().int().positive();
const DRIVER_RATE_WINDOW_MS = 10 * 60_000;
const DRIVER_RATE_MAX_BUCKETS = 10_000;
const driverRateBuckets = new Map<string, { count: number; resetAt: number }>();
const assignmentSchema = z.object({
  deliveryId: z.number().int().positive(),
  driverUserId: z.string().min(1).nullable().optional(),
});

const gpsFields = {
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracyMeters: z.number().min(0).max(10_000).optional(),
  gpsOverrideReason: z.string().trim().min(8).max(500).optional(),
};
const driverMilestoneSchema = z.object({
  milestoneKey: z.enum(["picked_up", "hub_arrived", "hub_departed", "out_for_delivery"]),
  notes: z.string().trim().max(1000).optional(),
  occurredAt: z.iso.datetime(),
  ...gpsFields,
  clientSubmissionId: z.uuid(),
}).superRefine((input, ctx) => {
  const hasLatitude = input.latitude !== undefined;
  const hasLongitude = input.longitude !== undefined;
  if (hasLatitude !== hasLongitude) {
    ctx.addIssue({ code: "custom", path: ["latitude"], message: "Capture both GPS coordinates or provide an override reason" });
  }
  if (!hasLatitude && !input.gpsOverrideReason) {
    ctx.addIssue({ code: "custom", path: ["gpsOverrideReason"], message: "A reason is required when GPS is unavailable" });
  }
});
const driverProofSchema = z.object({
  recipientName: z.string().trim().min(2).max(100),
  notes: z.string().trim().max(1000).optional(),
  signatureSource: z.enum(["drawn", "uploaded"]),
  signatureDataUrl: z.string().max(1_500_000),
  photoDataUrl: z.string().max(4_500_000),
  occurredAt: z.iso.datetime(),
  ...gpsFields,
  clientSubmissionId: z.uuid(),
}).superRefine((input, ctx) => {
  if (input.signatureDataUrl.length === 0) {
    ctx.addIssue({ code: "custom", path: ["signatureDataUrl"], message: "A recipient signature is required" });
  }
  if (input.photoDataUrl.length === 0) {
    ctx.addIssue({ code: "custom", path: ["photoDataUrl"], message: "A delivery photo is required" });
  }
  if ((input.latitude === undefined) !== (input.longitude === undefined)) {
    ctx.addIssue({ code: "custom", path: ["latitude"], message: "Capture both GPS coordinates or provide an override reason" });
  }
  if (input.latitude === undefined && !input.gpsOverrideReason) {
    ctx.addIssue({ code: "custom", path: ["gpsOverrideReason"], message: "A reason is required when GPS is unavailable" });
  }
});
const failedDeliverySchema = z.object({
  reason: z.string().trim().min(3).max(160),
  notes: z.string().trim().max(1000).optional(),
  occurredAt: z.iso.datetime(),
  ...gpsFields,
  clientSubmissionId: z.uuid(),
}).superRefine((input, ctx) => {
  if ((input.latitude === undefined) !== (input.longitude === undefined)) {
    ctx.addIssue({ code: "custom", path: ["latitude"], message: "Capture both GPS coordinates or provide an override reason" });
  }
  if (input.latitude === undefined && !input.gpsOverrideReason) {
    ctx.addIssue({ code: "custom", path: ["gpsOverrideReason"], message: "A reason is required when GPS is unavailable" });
  }
});

const statusLabels: Record<string, string> = {
  pending: "Pending",
  in_transit: "In transit",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
const milestoneLabels: Record<string, string> = {
  shipment_created: "Shipment created",
  picked_up: "Picked up",
  hub_arrived: "Arrived at hub",
  hub_departed: "Departed hub",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  failed_delivery: "Delivery attempt failed",
};

function allowDriverAction(userId: string, deliveryId: number, action: string, maxCount: number): boolean {
  const now = Date.now();
  const key = `${action}:${userId}:${deliveryId}`;
  const bucket = driverRateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (!bucket && driverRateBuckets.size >= DRIVER_RATE_MAX_BUCKETS) {
      for (const [bucketKey, value] of driverRateBuckets) {
        if (value.resetAt <= now) driverRateBuckets.delete(bucketKey);
      }
      if (driverRateBuckets.size >= DRIVER_RATE_MAX_BUCKETS) return false;
    }
    driverRateBuckets.set(key, { count: 1, resetAt: now + DRIVER_RATE_WINDOW_MS });
  } else if (bucket.count >= maxCount) {
    return false;
  } else {
    bucket.count += 1;
  }
  return true;
}

function respondRateLimited(res: import("express").Response): void {
  res.setHeader("Retry-After", String(DRIVER_RATE_WINDOW_MS / 1000));
  res.status(429).json({ error: "Too many delivery updates. Try again later." });
}

function safeOccurredAt(value: string): Date | null {
  const occurredAt = new Date(value);
  const now = Date.now();
  if (!Number.isFinite(occurredAt.getTime()) || occurredAt.getTime() > now + 5 * 60_000 || occurredAt.getTime() < now - 7 * 24 * 60 * 60_000) {
    return null;
  }
  return occurredAt;
}

function parseImageDataUrl(dataUrl: string | undefined, maxBytes: number): { bytes: Buffer; mimeType: string } | null {
  if (!dataUrl) return null;
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) throw new Error("Use a PNG, JPEG, or WebP image");
  const [, mimeType, encoded] = match;
  const bytes = Buffer.from(encoded, "base64");
  if (!bytes.length || bytes.byteLength > maxBytes) throw new Error("Image exceeds the allowed size");
  const validHeader = mimeType === "image/png"
    ? bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : mimeType === "image/jpeg"
      ? bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!validHeader) throw new Error("The image contents do not match the selected format");
  return { bytes, mimeType };
}

async function canManageDeliveries(userId: string, role: string): Promise<boolean> {
  return role === "admin" || await userHasPermission(userId, role, "deliveries", "manage");
}

async function notifyClient(deliveryId: number, eventName: string, eventId: number, body: string): Promise<void> {
  const [client] = await db.select({
    email: clientsTable.email,
  }).from(deliveriesTable)
    .innerJoin(clientsTable, eq(deliveriesTable.clientId, clientsTable.id))
    .where(eq(deliveriesTable.id, deliveryId))
    .limit(1);
  if (!client?.email || !z.email().safeParse(client.email).success) return;
  const [delivery] = await db.select({ trackingNumber: deliveriesTable.trackingNumber })
    .from(deliveriesTable).where(eq(deliveriesTable.id, deliveryId)).limit(1);
  if (!delivery) return;
  await enqueueCustomerNotification(
    notificationEventKey(eventName, deliveryId, eventId),
    {
      to: client.email,
      subject: `Global Express shipment update: ${delivery.trackingNumber}`,
      text: `${body}\nTracking number: ${delivery.trackingNumber}`,
    },
  );
}

router.get("/driver/workspace", async (req, res): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ error: "Sign in to view assigned shipments" });
    return;
  }
  const rows = await db.select({
    delivery: deliveriesTable,
    clientPhone: clientsTable.phone,
  }).from(deliveriesTable)
    .innerJoin(clientsTable, eq(deliveriesTable.clientId, clientsTable.id))
    .where(and(
      eq(deliveriesTable.assignedDriverId, req.user.id),
      inArray(deliveriesTable.status, ["pending", "in_transit"]),
    ))
    .orderBy(deliveriesTable.scheduledDate, deliveriesTable.id)
    .limit(100);
  const deliveryIds = rows.map(({ delivery }) => delivery.id);
  const milestones = deliveryIds.length
    ? await db.select().from(deliveryMilestonesTable)
      .where(inArray(deliveryMilestonesTable.deliveryId, deliveryIds))
      .orderBy(deliveryMilestonesTable.occurredAt, deliveryMilestonesTable.id)
      .limit(5000)
    : [];
  const grouped = new Map<number, typeof milestones>();
  for (const milestone of milestones) {
    const list = grouped.get(milestone.deliveryId) ?? [];
    list.push(milestone);
    grouped.set(milestone.deliveryId, list);
  }
  res.json({
    shipments: rows.map(({ delivery, clientPhone }) => ({
      id: delivery.id,
      trackingNumber: delivery.trackingNumber,
      status: delivery.status,
      statusLabel: statusLabels[delivery.status] ?? "Shipment update",
      scheduledDate: delivery.scheduledDate,
      clientName: delivery.clientName,
      clientPhone,
      originAddress: delivery.originAddress,
      destinationAddress: delivery.destinationAddress,
      notes: delivery.notes,
      milestones: (grouped.get(delivery.id) ?? []).map((milestone) => ({
        milestoneKey: milestone.milestoneKey,
        label: milestoneLabels[milestone.milestoneKey] ?? "Shipment update",
        occurredAt: milestone.occurredAt.toISOString(),
        notes: milestone.notes,
      })),
    })),
  });
});

router.get("/driver/eligible-users", async (req, res): Promise<void> => {
  if (!req.user || !(await canManageDeliveries(req.user.id, req.user.role))) {
    res.status(req.user ? 403 : 401).json({ error: "Delivery management access required" });
    return;
  }
  const users = await db.select().from(usersTable)
    .where(eq(usersTable.isActive, true))
    .orderBy(usersTable.firstName, usersTable.username)
    .limit(500);
  res.json(users.filter((user) => user.role === "driver").map((user) => ({
    id: user.id,
    name: [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || user.email || "Staff member",
    email: user.email,
    role: user.role === "user" ? "operations" : user.role,
  })));
});

router.post("/driver/assignments", async (req, res): Promise<void> => {
  if (!req.user || !(await canManageDeliveries(req.user.id, req.user.role))) {
    res.status(req.user ? 403 : 401).json({ error: "Delivery management access required" });
    return;
  }
  const parsed = assignmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid assignment" });
    return;
  }
  const { deliveryId, driverUserId = null } = parsed.data;
  if (driverUserId) {
    const [user] = await db.select().from(usersTable)
      .where(and(eq(usersTable.id, driverUserId), eq(usersTable.isActive, true))).limit(1);
    if (!user || user.role !== "driver") {
      res.status(400).json({ error: "Choose an active driver account" });
      return;
    }
  }
  const result = await db.transaction(async (tx) => {
    const [delivery] = await tx.select().from(deliveriesTable)
      .where(eq(deliveriesTable.id, deliveryId)).for("update").limit(1);
    if (!delivery) return { kind: "not-found" as const };
    if (delivery.status === "delivered" || delivery.status === "cancelled") return { kind: "closed" as const };
    if (delivery.assignedDriverId === driverUserId) {
      return { kind: "unchanged" as const, delivery };
    }
    await tx.update(deliveriesTable)
      .set({ assignedDriverId: driverUserId, updatedAt: new Date() })
      .where(eq(deliveriesTable.id, delivery.id));
    await tx.insert(auditEventsTable).values({
      actorUserId: req.user?.id ?? null,
      action: driverUserId ? "shipment.driver_assigned" : "shipment.driver_unassigned",
      entityType: "shipment",
      entityId: delivery.id,
      entityLabel: delivery.trackingNumber,
      details: { assignedDriverId: driverUserId },
    });
    return { kind: "updated" as const, delivery: { ...delivery, assignedDriverId: driverUserId } };
  });
  if (result.kind === "not-found") {
    res.status(404).json({ error: "Shipment not found" });
    return;
  }
  if (result.kind === "closed") {
    res.status(409).json({ error: "Delivered or cancelled shipments cannot be assigned" });
    return;
  }
  const [client] = await db.select({ phone: clientsTable.phone })
    .from(clientsTable).where(eq(clientsTable.id, result.delivery.clientId)).limit(1);
  const milestones = await db.select().from(deliveryMilestonesTable)
    .where(eq(deliveryMilestonesTable.deliveryId, result.delivery.id))
    .orderBy(deliveryMilestonesTable.occurredAt, deliveryMilestonesTable.id);
  res.json({
    id: result.delivery.id,
    trackingNumber: result.delivery.trackingNumber,
    status: result.delivery.status,
    statusLabel: statusLabels[result.delivery.status] ?? "Shipment update",
    scheduledDate: result.delivery.scheduledDate,
    clientName: result.delivery.clientName,
    clientPhone: client?.phone ?? "",
    originAddress: result.delivery.originAddress,
    destinationAddress: result.delivery.destinationAddress,
    notes: result.delivery.notes,
    milestones: milestones.map((milestone) => ({
      milestoneKey: milestone.milestoneKey,
      label: milestoneLabels[milestone.milestoneKey] ?? "Shipment update",
      occurredAt: milestone.occurredAt.toISOString(),
      notes: milestone.notes,
    })),
  });
});

router.post("/driver/shipments/:id/milestones", async (req, res): Promise<void> => {
  const id = shipmentIdSchema.safeParse(req.params.id);
  const parsed = driverMilestoneSchema.safeParse(req.body);
  if (!req.user) {
    res.status(401).json({ error: "Sign in to record shipment updates" });
    return;
  }
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: parsed.success ? "Invalid shipment id" : parsed.error.issues[0]?.message ?? "Invalid milestone" });
    return;
  }
  if (!allowDriverAction(req.user.id, id.data, "milestone", 30)) {
    respondRateLimited(res);
    return;
  }
  const occurredAt = safeOccurredAt(parsed.data.occurredAt);
  if (!occurredAt) {
    res.status(400).json({ error: "Milestone time must be within the last seven days and not in the future" });
    return;
  }
  const result = await db.transaction(async (tx) => {
    const [delivery] = await tx.select().from(deliveriesTable)
      .where(and(eq(deliveriesTable.id, id.data), eq(deliveriesTable.assignedDriverId, req.user!.id)))
      .for("update").limit(1);
    if (!delivery) return { kind: "not-assigned" as const };
    const [duplicate] = await tx.select().from(deliveryMilestonesTable)
      .where(eq(deliveryMilestonesTable.clientSubmissionId, parsed.data.clientSubmissionId)).limit(1);
    if (duplicate) {
      return duplicate.deliveryId === delivery.id
        ? { kind: "duplicate" as const, milestone: duplicate }
        : { kind: "idempotency-conflict" as const };
    }
    if (delivery.status === "cancelled" || delivery.status === "delivered") return { kind: "closed" as const };
    if (parsed.data.milestoneKey === "picked_up") {
      if (delivery.status !== "pending") return { kind: "invalid-order" as const };
      const [existingPickup] = await tx.select({ id: deliveryMilestonesTable.id })
        .from(deliveryMilestonesTable)
        .where(and(
          eq(deliveryMilestonesTable.deliveryId, delivery.id),
          eq(deliveryMilestonesTable.milestoneKey, "picked_up"),
        )).limit(1);
      if (existingPickup) return { kind: "duplicate-pickup" as const };
    } else {
      if (delivery.status !== "in_transit") return { kind: "invalid-order" as const };
      const [pickup] = await tx.select({ id: deliveryMilestonesTable.id })
        .from(deliveryMilestonesTable)
        .where(and(
          eq(deliveryMilestonesTable.deliveryId, delivery.id),
          eq(deliveryMilestonesTable.milestoneKey, "picked_up"),
        )).limit(1);
      if (!pickup) return { kind: "invalid-order" as const };
    }
    const [milestone] = await tx.insert(deliveryMilestonesTable).values({
      deliveryId: delivery.id,
      milestoneKey: parsed.data.milestoneKey,
      notes: parsed.data.notes ?? null,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
      accuracyMeters: parsed.data.accuracyMeters ?? null,
      gpsOverrideReason: parsed.data.gpsOverrideReason ?? null,
      clientSubmissionId: parsed.data.clientSubmissionId,
      actorUserId: req.user!.id,
      occurredAt,
    }).returning();
    if (!milestone) return { kind: "save-failed" as const };
    if (parsed.data.milestoneKey === "picked_up" && delivery.status === "pending") {
      await tx.update(deliveriesTable).set({ status: "in_transit", updatedAt: new Date() })
        .where(eq(deliveriesTable.id, delivery.id));
    }
    await tx.insert(auditEventsTable).values({
      actorUserId: req.user!.id,
      action: "shipment.milestone_recorded",
      entityType: "shipment",
      entityId: delivery.id,
      entityLabel: delivery.trackingNumber,
      details: { milestone: parsed.data.milestoneKey },
    });
    return { kind: "created" as const, milestone, delivery };
  });
  if (result.kind === "not-assigned") {
    res.status(409).json({ error: "This shipment is not assigned to your account" });
    return;
  }
  if (result.kind === "closed") {
    res.status(409).json({ error: "Delivered or cancelled shipments cannot be updated" });
    return;
  }
  if (result.kind === "invalid-order" || result.kind === "duplicate-pickup") {
    res.status(409).json({ error: "Record the shipment milestones in order" });
    return;
  }
  if (result.kind === "idempotency-conflict") {
    res.status(409).json({ error: "This offline update id was already used for another shipment" });
    return;
  }
  if (result.kind === "save-failed") {
    res.status(500).json({ error: "Unable to save the milestone" });
    return;
  }
  if (result.kind === "created") {
    await notifyClient(
      result.delivery.id,
      "shipment_milestone",
      result.milestone.id,
      `${milestoneLabels[result.milestone.milestoneKey] ?? "A shipment milestone"} was recorded.`,
    );
  }
  res.status(201).json(result.milestone);
});

router.post("/driver/shipments/:id/proof", async (req, res): Promise<void> => {
  const id = shipmentIdSchema.safeParse(req.params.id);
  const parsed = driverProofSchema.safeParse(req.body);
  if (!req.user) {
    res.status(401).json({ error: "Sign in to submit proof of delivery" });
    return;
  }
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: parsed.success ? "Invalid shipment id" : parsed.error.issues[0]?.message ?? "Invalid proof" });
    return;
  }
  if (!allowDriverAction(req.user.id, id.data, "proof", 5)) {
    respondRateLimited(res);
    return;
  }
  const occurredAt = safeOccurredAt(parsed.data.occurredAt);
  if (!occurredAt) {
    res.status(400).json({ error: "Proof time must be within the last seven days and not in the future" });
    return;
  }
  let signature: ReturnType<typeof parseImageDataUrl>;
  let photo: ReturnType<typeof parseImageDataUrl>;
  try {
    signature = parseImageDataUrl(parsed.data.signatureDataUrl, 1_000_000);
    photo = parseImageDataUrl(parsed.data.photoDataUrl, 3_000_000);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Invalid proof image" });
    return;
  }
  const [preflightDelivery] = await db.select({
    status: deliveriesTable.status,
  }).from(deliveriesTable)
    .where(and(
      eq(deliveriesTable.id, id.data),
      eq(deliveriesTable.assignedDriverId, req.user.id),
    )).limit(1);
  if (!preflightDelivery) {
    res.status(409).json({ error: "This shipment is not assigned to your account" });
    return;
  }
  if (preflightDelivery.status !== "in_transit") {
    res.status(409).json({ error: "Record pickup before submitting proof of delivery" });
    return;
  }
  const [existingSubmission] = await db.select().from(deliveryProofsTable)
    .where(eq(deliveryProofsTable.clientSubmissionId, parsed.data.clientSubmissionId)).limit(1);
  if (existingSubmission) {
    if (existingSubmission.deliveryId !== id.data) {
      res.status(409).json({ error: "This offline update id was already used for another shipment" });
      return;
    }
    res.status(201).json({
      id: existingSubmission.id,
      deliveryId: existingSubmission.deliveryId,
      version: existingSubmission.version,
      recipientName: existingSubmission.recipientName,
      notes: existingSubmission.notes,
      createdAt: existingSubmission.createdAt,
    });
    return;
  }
  const [existingProof] = await db.select({ id: deliveryProofsTable.id })
    .from(deliveryProofsTable)
    .where(eq(deliveryProofsTable.deliveryId, id.data))
    .limit(1);
  if (existingProof) {
    res.status(409).json({ error: "Proof of delivery has already been recorded" });
    return;
  }
  const signatureObjectKey = `proofs/${id.data}/1/${randomUUID()}-signature`;
  const photoObjectKey = `proofs/${id.data}/1/${randomUUID()}-photo`;
  try {
    if (!signature || !photo) {
      res.status(400).json({ error: "A recipient signature and delivery photo are required" });
      return;
    }
    await putPrivateR2Object(signatureObjectKey, signature.bytes, signature.mimeType);
    await putPrivateR2Object(photoObjectKey, photo.bytes, photo.mimeType);
  } catch (error) {
    await Promise.allSettled([
      deletePrivateR2Object(signatureObjectKey),
      deletePrivateR2Object(photoObjectKey),
    ]);
    req.log.error({ err: error, deliveryId: id.data }, "Could not store driver proof media");
    res.status(error instanceof R2StorageNotConfiguredError ? 503 : 502)
      .json({ error: "Could not store delivery proof media" });
    return;
  }
  const result = await db.transaction(async (tx) => {
    const [delivery] = await tx.select().from(deliveriesTable)
      .where(and(eq(deliveriesTable.id, id.data), eq(deliveriesTable.assignedDriverId, req.user!.id)))
      .for("update").limit(1);
    if (!delivery) return { kind: "not-assigned" as const };
    const [duplicate] = await tx.select().from(deliveryProofsTable)
      .where(eq(deliveryProofsTable.clientSubmissionId, parsed.data.clientSubmissionId)).limit(1);
    if (duplicate) {
      return duplicate.deliveryId === delivery.id
        ? { kind: "duplicate" as const, proof: duplicate }
        : { kind: "idempotency-conflict" as const };
    }
    if (delivery.status !== "in_transit") return { kind: "invalid-status" as const };
    const [existing] = await tx.select({ id: deliveryProofsTable.id })
      .from(deliveryProofsTable).where(eq(deliveryProofsTable.deliveryId, delivery.id)).limit(1);
    if (existing) return { kind: "existing-proof" as const };
    const [proof] = await tx.insert(deliveryProofsTable).values({
      deliveryId: delivery.id,
      version: 1,
      recipientName: parsed.data.recipientName,
      notes: parsed.data.notes ?? null,
      signatureSource: signature ? parsed.data.signatureSource : null,
      signatureMimeType: signature?.mimeType ?? null,
      signatureObjectKey,
      photoMimeType: photo?.mimeType ?? null,
      photoObjectKey,
      submittedBy: req.user!.id,
      clientSubmissionId: parsed.data.clientSubmissionId,
    }).returning();
    if (!proof) return { kind: "save-failed" as const };
    const [milestone] = await tx.insert(deliveryMilestonesTable).values({
      deliveryId: delivery.id,
      milestoneKey: "delivered",
      notes: parsed.data.notes ?? null,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
      accuracyMeters: parsed.data.accuracyMeters ?? null,
      gpsOverrideReason: parsed.data.gpsOverrideReason ?? null,
      clientSubmissionId: parsed.data.clientSubmissionId,
      actorUserId: req.user!.id,
      occurredAt,
    }).returning();
    if (!milestone) return { kind: "save-failed" as const };
    await tx.update(deliveriesTable).set({
      status: "delivered",
      deliveredAt: occurredAt,
      updatedAt: new Date(),
    }).where(eq(deliveriesTable.id, delivery.id));
    await tx.insert(auditEventsTable).values({
      actorUserId: req.user!.id,
      action: "shipment.proof_recorded",
      entityType: "shipment",
      entityId: delivery.id,
      entityLabel: delivery.trackingNumber,
      details: { hasSignature: Boolean(signature), hasPhoto: Boolean(photo) },
    });
    return { kind: "created" as const, proof, delivery };
  }).catch(async (error: unknown) => {
    await Promise.allSettled([
      deletePrivateR2Object(signatureObjectKey),
      deletePrivateR2Object(photoObjectKey),
    ]);
    req.log.error({ err: error, deliveryId: id.data }, "Could not save driver proof metadata");
    res.status(500).json({ error: "Unable to save proof of delivery" });
    return null;
  });
  if (!result) return;
  if (result.kind !== "created") {
    await Promise.allSettled([
      deletePrivateR2Object(signatureObjectKey),
      deletePrivateR2Object(photoObjectKey),
    ]);
  }
  if (result.kind === "not-assigned") {
    res.status(409).json({ error: "This shipment is not assigned to your account" });
    return;
  }
  if (result.kind === "invalid-status") {
    res.status(409).json({ error: "Record pickup before submitting proof of delivery" });
    return;
  }
  if (result.kind === "existing-proof") {
    res.status(409).json({ error: "Proof of delivery has already been recorded" });
    return;
  }
  if (result.kind === "idempotency-conflict") {
    res.status(409).json({ error: "This offline update id was already used for another shipment" });
    return;
  }
  if (result.kind === "save-failed") {
    res.status(500).json({ error: "Unable to save proof of delivery" });
    return;
  }
  if (result.kind === "created") {
    await notifyClient(result.delivery.id, "shipment_delivered", result.proof.id, "Your shipment was delivered.");
  }
  res.status(201).json({
    id: result.proof.id,
    deliveryId: result.proof.deliveryId,
    version: result.proof.version,
    recipientName: result.proof.recipientName,
    notes: result.proof.notes,
    createdAt: result.proof.createdAt,
  });
});

router.post("/driver/shipments/:id/failed-deliveries", async (req, res): Promise<void> => {
  const id = shipmentIdSchema.safeParse(req.params.id);
  const parsed = failedDeliverySchema.safeParse(req.body);
  if (!req.user) {
    res.status(401).json({ error: "Sign in to report a failed delivery" });
    return;
  }
  if (!id.success || !parsed.success) {
    res.status(400).json({ error: parsed.success ? "Invalid shipment id" : parsed.error.issues[0]?.message ?? "Invalid report" });
    return;
  }
  if (!allowDriverAction(req.user.id, id.data, "failed-delivery", 10)) {
    respondRateLimited(res);
    return;
  }
  const occurredAt = safeOccurredAt(parsed.data.occurredAt);
  if (!occurredAt) {
    res.status(400).json({ error: "Report time must be within the last seven days and not in the future" });
    return;
  }
  const result = await db.transaction(async (tx) => {
    const [delivery] = await tx.select().from(deliveriesTable)
      .where(and(eq(deliveriesTable.id, id.data), eq(deliveriesTable.assignedDriverId, req.user!.id)))
      .for("update").limit(1);
    if (!delivery) return { kind: "not-assigned" as const };
    const [duplicate] = await tx.select().from(deliveryFailuresTable)
      .where(eq(deliveryFailuresTable.clientSubmissionId, parsed.data.clientSubmissionId)).limit(1);
    if (duplicate) {
      return duplicate.deliveryId === delivery.id
        ? { kind: "duplicate" as const, failure: duplicate }
        : { kind: "idempotency-conflict" as const };
    }
    if (delivery.status !== "in_transit") return { kind: "closed" as const };
    const failureNotes = [parsed.data.reason, parsed.data.notes].filter(Boolean).join(" — ");
    const [failure] = await tx.insert(deliveryFailuresTable).values({
      deliveryId: delivery.id,
      reason: parsed.data.reason,
      notes: parsed.data.notes ?? null,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
      accuracyMeters: parsed.data.accuracyMeters ?? null,
      gpsOverrideReason: parsed.data.gpsOverrideReason ?? null,
      clientSubmissionId: parsed.data.clientSubmissionId,
      actorUserId: req.user!.id,
      occurredAt,
    }).returning();
    if (!failure) return { kind: "save-failed" as const };
    const [milestone] = await tx.insert(deliveryMilestonesTable).values({
      deliveryId: delivery.id,
      milestoneKey: "failed_delivery",
      notes: failureNotes,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
      accuracyMeters: parsed.data.accuracyMeters ?? null,
      gpsOverrideReason: parsed.data.gpsOverrideReason ?? null,
      clientSubmissionId: parsed.data.clientSubmissionId,
      actorUserId: req.user!.id,
      occurredAt,
    }).returning();
    if (!milestone) return { kind: "save-failed" as const };
    await tx.insert(auditEventsTable).values({
      actorUserId: req.user!.id,
      action: "shipment.delivery_failed",
      entityType: "shipment",
      entityId: delivery.id,
      entityLabel: delivery.trackingNumber,
      details: { failureId: failure.id },
    });
    return { kind: "created" as const, failure, delivery };
  });
  if (result.kind === "not-assigned") {
    res.status(409).json({ error: "This shipment is not assigned to your account" });
    return;
  }
  if (result.kind === "closed") {
    res.status(409).json({ error: "Failed delivery reports are only available for active shipments" });
    return;
  }
  if (result.kind === "idempotency-conflict") {
    res.status(409).json({ error: "This offline update id was already used for another shipment" });
    return;
  }
  if (result.kind === "save-failed") {
    res.status(500).json({ error: "Unable to save the failed-delivery report" });
    return;
  }
  if (result.kind === "created") {
    await notifyClient(
      result.delivery.id,
      "shipment_failed_delivery",
      result.failure.id,
      `A delivery attempt could not be completed: ${result.failure.reason}.`,
    );
  }
  res.status(201).json(result.kind === "created" ? result.failure : {
    id: result.failure.id,
    deliveryId: result.failure.deliveryId,
    reason: result.failure.reason,
    occurredAt: result.failure.occurredAt,
  });
});

export default router;
