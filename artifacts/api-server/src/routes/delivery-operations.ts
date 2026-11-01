import { and, desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import {
  auditEventsTable,
  db,
  deliveriesTable,
  deliveryMilestonesTable,
  deliveryProofsTable,
} from "@workspace/db";
import { enqueueShipmentCustomerEmail, notificationEventKey } from "../lib/customer-email";

const router: IRouter = Router();
const idSchema = z.coerce.number().int().positive();
const milestoneSchema = z.object({
  milestoneKey: z.enum(["picked_up", "hub_arrived", "hub_departed", "out_for_delivery"]),
  locationName: z.string().trim().max(160).optional(),
  notes: z.string().trim().max(1000).optional(),
  occurredAt: z.iso.datetime().optional(),
});
const proofSchema = z.object({
  recipientName: z.string().trim().min(2).max(100),
  notes: z.string().trim().max(1000).optional(),
  signatureSource: z.enum(["drawn", "uploaded"]).optional(),
  signatureDataUrl: z.string().max(1_500_000).optional(),
  photoDataUrl: z.string().max(4_200_000).optional(),
  correctionReason: z.string().trim().min(8).max(500).optional(),
}).refine((value) => Boolean(value.signatureDataUrl || value.photoDataUrl), {
  message: "Add a signature or delivery photo",
});

function parseImageDataUrl(
  dataUrl: string | undefined,
  maxBytes: number,
): { bytes: Buffer; mimeType: string } | null {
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

async function getDelivery(id: number) {
  const [delivery] = await db.select().from(deliveriesTable)
    .where(eq(deliveriesTable.id, id)).limit(1);
  return delivery;
}

router.get("/deliveries/:id/milestones", async (req, res): Promise<void> => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid shipment id" });
    return;
  }
  if (!(await getDelivery(id.data))) {
    res.status(404).json({ error: "Shipment not found" });
    return;
  }
  const milestones = await db.select().from(deliveryMilestonesTable)
    .where(eq(deliveryMilestonesTable.deliveryId, id.data))
    .orderBy(deliveryMilestonesTable.occurredAt, deliveryMilestonesTable.id);
  res.json(milestones);
});

router.post("/deliveries/:id/milestones", async (req, res): Promise<void> => {
  const id = idSchema.safeParse(req.params.id);
  const input = milestoneSchema.safeParse(req.body);
  if (!id.success || !input.success) {
    res.status(400).json({ error: "Invalid shipment milestone" });
    return;
  }
  const result = await db.transaction(async (tx) => {
    const [delivery] = await tx.select().from(deliveriesTable)
      .where(eq(deliveriesTable.id, id.data)).for("update");
    if (!delivery) return { kind: "not-found" as const };
    if (delivery.status === "cancelled" || delivery.status === "delivered") {
      return { kind: "closed" as const };
    }
    if (input.data.milestoneKey === "picked_up") {
      const [existingPickup] = await tx.select({ id: deliveryMilestonesTable.id })
        .from(deliveryMilestonesTable)
        .where(and(
          eq(deliveryMilestonesTable.deliveryId, delivery.id),
          eq(deliveryMilestonesTable.milestoneKey, "picked_up"),
        )).limit(1);
      if (existingPickup) return { kind: "duplicate-pickup" as const };
    } else if (delivery.status !== "in_transit") {
      return { kind: "not-picked-up" as const };
    }

    const [milestone] = await tx.insert(deliveryMilestonesTable).values({
      deliveryId: delivery.id,
      milestoneKey: input.data.milestoneKey,
      locationName: input.data.locationName || null,
      notes: input.data.notes || null,
      actorUserId: req.user?.id ?? null,
      occurredAt: input.data.occurredAt ? new Date(input.data.occurredAt) : new Date(),
    }).returning();

    if (input.data.milestoneKey === "picked_up" && delivery.status === "pending") {
      await tx.update(deliveriesTable).set({ status: "in_transit", updatedAt: new Date() })
        .where(eq(deliveriesTable.id, delivery.id));
      await tx.insert(auditEventsTable).values({
        actorUserId: req.user?.id ?? null,
        action: "shipment.status_changed",
        entityType: "shipment",
        entityId: delivery.id,
        entityLabel: delivery.trackingNumber,
        details: { fromStatus: "pending", toStatus: "in_transit", milestone: "picked_up" },
      });
    }
    await tx.insert(auditEventsTable).values({
      actorUserId: req.user?.id ?? null,
      action: "shipment.milestone_recorded",
      entityType: "shipment",
      entityId: delivery.id,
      entityLabel: delivery.trackingNumber,
      details: { milestone: input.data.milestoneKey },
    });
    return { kind: "created" as const, milestone };
  });

  if (result.kind === "not-found") {
    res.status(404).json({ error: "Shipment not found" });
    return;
  }
  if (result.kind === "closed") {
    res.status(409).json({ error: "Milestones cannot be added to a delivered or cancelled shipment" });
    return;
  }
  if (result.kind === "duplicate-pickup") {
    res.status(409).json({ error: "Pickup has already been recorded" });
    return;
  }
  if (result.kind === "not-picked-up") {
    res.status(409).json({ error: "Record pickup before later milestones" });
    return;
  }
  await enqueueShipmentCustomerEmail(
    result.milestone.deliveryId,
    notificationEventKey("shipment_milestone", result.milestone.deliveryId, result.milestone.id),
    "Global Express shipment milestone update",
    `${result.milestone.milestoneKey.replaceAll("_", " ")} was recorded.`,
  ).catch(() => {
    req.log.error({ deliveryId: result.milestone.deliveryId }, "Shipment notification could not be queued");
  });
  res.status(201).json(result.milestone);
});

router.get("/deliveries/:id/proof", async (req, res): Promise<void> => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid shipment id" });
    return;
  }
  if (!(await getDelivery(id.data))) {
    res.status(404).json({ error: "Shipment not found" });
    return;
  }
  const [proof] = await db.select().from(deliveryProofsTable)
    .where(eq(deliveryProofsTable.deliveryId, id.data))
    .orderBy(desc(deliveryProofsTable.version))
    .limit(1);
  if (!proof) {
    res.json(null);
    return;
  }
  res.json({
    id: proof.id,
    deliveryId: proof.deliveryId,
    version: proof.version,
    recipientName: proof.recipientName,
    notes: proof.notes,
    signatureSource: proof.signatureSource,
    signatureDataUrl: proof.signatureBytes && proof.signatureMimeType
      ? `data:${proof.signatureMimeType};base64,${proof.signatureBytes.toString("base64")}`
      : null,
    photoDataUrl: proof.photoBytes && proof.photoMimeType
      ? `data:${proof.photoMimeType};base64,${proof.photoBytes.toString("base64")}`
      : null,
    correctionReason: proof.correctionReason,
    createdAt: proof.createdAt,
  });
});

router.post("/deliveries/:id/proof", async (req, res): Promise<void> => {
  const id = idSchema.safeParse(req.params.id);
  const input = proofSchema.safeParse(req.body);
  if (!id.success || !input.success) {
    res.status(400).json({ error: input.success ? "Invalid shipment id" : input.error.issues[0]?.message ?? "Invalid proof data" });
    return;
  }
  const [delivery] = await db.select().from(deliveriesTable)
    .where(eq(deliveriesTable.id, id.data)).limit(1);
  if (!delivery) {
    res.status(404).json({ error: "Shipment not found" });
    return;
  }
  if (delivery.status === "cancelled") {
    res.status(409).json({ error: "Cancelled shipments cannot receive proof of delivery" });
    return;
  }
  const [latest] = await db.select().from(deliveryProofsTable)
    .where(eq(deliveryProofsTable.deliveryId, delivery.id))
    .orderBy(desc(deliveryProofsTable.version)).limit(1);
  if (latest && req.user?.role !== "admin") {
    res.status(403).json({ error: "Only administrators may correct completed proof" });
    return;
  }
  if (latest && !input.data.correctionReason) {
    res.status(400).json({ error: "A reason is required to correct proof" });
    return;
  }
  if (!latest && input.data.correctionReason) {
    res.status(400).json({ error: "Correction reason is only used when replacing existing proof" });
    return;
  }

  let signature: ReturnType<typeof parseImageDataUrl>;
  let photo: ReturnType<typeof parseImageDataUrl>;
  try {
    signature = parseImageDataUrl(input.data.signatureDataUrl, 1_000_000);
    photo = parseImageDataUrl(input.data.photoDataUrl, 3_000_000);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Invalid proof image" });
    return;
  }

  const [proof] = await db.insert(deliveryProofsTable).values({
    deliveryId: delivery.id,
    version: (latest?.version ?? 0) + 1,
    recipientName: input.data.recipientName,
    notes: input.data.notes || null,
    signatureSource: signature ? input.data.signatureSource ?? "uploaded" : null,
    signatureMimeType: signature?.mimeType ?? null,
    signatureBytes: signature?.bytes ?? null,
    photoMimeType: photo?.mimeType ?? null,
    photoBytes: photo?.bytes ?? null,
    submittedBy: req.user?.id ?? null,
    correctionReason: input.data.correctionReason ?? null,
  }).returning();
  if (!proof) {
    res.status(500).json({ error: "Unable to save proof of delivery" });
    return;
  }
  await db.insert(auditEventsTable).values({
    actorUserId: req.user?.id ?? null,
    action: latest ? "shipment.proof_corrected" : "shipment.proof_recorded",
    entityType: "shipment",
    entityId: delivery.id,
    entityLabel: delivery.trackingNumber,
    details: {
      proofVersion: proof.version,
      hasSignature: Boolean(signature),
      hasPhoto: Boolean(photo),
      ...(latest ? { correctionReason: input.data.correctionReason! } : {}),
    },
  });
  res.status(201).json({
    id: proof.id,
    deliveryId: proof.deliveryId,
    version: proof.version,
    recipientName: proof.recipientName,
    notes: proof.notes,
    signatureSource: proof.signatureSource,
    createdAt: proof.createdAt,
  });
});

export default router;
