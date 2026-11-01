import { desc, eq, inArray } from "drizzle-orm";
import { Router, type IRouter } from "express";
import {
  AcknowledgeExceptionBody,
  AcknowledgeExceptionParams,
  AcknowledgeExceptionResponse,
  GetExceptionSlaRulesResponse,
  ListExceptionsQueryParams,
  ListExceptionsResponse,
  UpdateExceptionSlaRulesBody,
  UpdateExceptionSlaRulesResponse,
} from "@workspace/api-zod";
import {
  auditEventsTable,
  db,
  deliveriesTable,
  deliveryFailuresTable,
  deliveryMilestonesTable,
  exceptionAcknowledgementsTable,
  exceptionSlaRulesTable,
  shipmentReturnsTable,
  usersTable,
} from "@workspace/db";

const router: IRouter = Router();
const MAX_ACTIVE_SHIPMENTS = 5_000;
const MAX_PENDING_RETURNS = 5_000;
const MAX_MILESTONES = 50_000;
const MAX_DELIVERY_FAILURES = 5_000;
const SLA_RULE_KEYS = ["due_soon", "stalled_milestone", "return_approval"] as const;
type SlaRuleKey = (typeof SLA_RULE_KEYS)[number];
type ExceptionType =
  | "overdue_shipment"
  | "due_soon_shipment"
  | "stalled_milestone"
  | "return_approval_overdue"
  | "failed_delivery";
type ExceptionEntityType = "shipment" | "return" | "delivery_failure";
type ExceptionRecord = {
  id: string;
  type: ExceptionType;
  severity: "warning" | "urgent";
  state: "new" | "acknowledged";
  entityType: ExceptionEntityType;
  entityId: number;
  deliveryId: number;
  entityLabel: string;
  clientName: string | null;
  scheduledDate: string | null;
  triggeredAt: string;
  ageHours: number;
  thresholdValue: number;
  thresholdUnit: "hours" | "days";
  lastMilestoneKey: string | null;
  lastMilestoneAt: string | null;
  itemName: string | null;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
};

class ExceptionDataLimitError extends Error {}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function shiftDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dateAtStart(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function exceptionKey(
  type: ExceptionType,
  entityType: ExceptionEntityType,
  entityId: number,
  occurredAt: Date,
): string {
  return `${type}:${entityType}:${entityId}:${occurredAt.getTime()}`;
}

function hoursSince(start: Date, now: Date): number {
  return Math.max(0, (now.getTime() - start.getTime()) / 3_600_000);
}

async function loadRules() {
  const rows = await db.select().from(exceptionSlaRulesTable).orderBy(exceptionSlaRulesTable.ruleKey);
  const map = new Map(rows.map((row) => [row.ruleKey, row]));
  if (SLA_RULE_KEYS.some((key) => !map.has(key))) {
    throw new Error("Exception SLA rules have not been initialized");
  }
  return map as Map<SlaRuleKey, (typeof rows)[number]>;
}

function ruleUnit(key: SlaRuleKey): "days" | "hours" {
  return key === "due_soon" ? "days" : "hours";
}

async function buildActiveExceptions(today: string): Promise<ExceptionRecord[]> {
  const rules = await loadRules();
  const now = new Date();
  const dueSoonDays = rules.get("due_soon")!.thresholdValue;
  const stalledHours = rules.get("stalled_milestone")!.thresholdValue;
  const returnApprovalHours = rules.get("return_approval")!.thresholdValue;

  const shipments = await db.select({
    id: deliveriesTable.id,
    trackingNumber: deliveriesTable.trackingNumber,
    clientName: deliveriesTable.clientName,
    scheduledDate: deliveriesTable.scheduledDate,
    createdAt: deliveriesTable.createdAt,
  }).from(deliveriesTable)
    .where(inArray(deliveriesTable.status, ["pending", "in_transit"]))
    .orderBy(deliveriesTable.id)
    .limit(MAX_ACTIVE_SHIPMENTS + 1);
  if (shipments.length > MAX_ACTIVE_SHIPMENTS) throw new ExceptionDataLimitError();

  const shipmentIds = shipments.map((shipment) => shipment.id);
  const milestones = shipmentIds.length
    ? await db.select({
        deliveryId: deliveryMilestonesTable.deliveryId,
        milestoneKey: deliveryMilestonesTable.milestoneKey,
        occurredAt: deliveryMilestonesTable.occurredAt,
      }).from(deliveryMilestonesTable)
        .where(inArray(deliveryMilestonesTable.deliveryId, shipmentIds))
        .orderBy(deliveryMilestonesTable.deliveryId, desc(deliveryMilestonesTable.occurredAt), desc(deliveryMilestonesTable.id))
        .limit(MAX_MILESTONES + 1)
    : [];
  if (milestones.length > MAX_MILESTONES) throw new ExceptionDataLimitError();

  const latestMilestone = new Map<number, (typeof milestones)[number]>();
  for (const milestone of milestones) {
    if (!latestMilestone.has(milestone.deliveryId)) {
      latestMilestone.set(milestone.deliveryId, milestone);
    }
  }

  const records: ExceptionRecord[] = [];
  for (const shipment of shipments) {
    const scheduledDay = shipment.scheduledDate.slice(0, 10);
    if (isIsoDate(scheduledDay)) {
      if (scheduledDay < today) {
        const triggeredAt = dateAtStart(shiftDate(scheduledDay, 1));
        records.push({
          id: exceptionKey("overdue_shipment", "shipment", shipment.id, triggeredAt),
          type: "overdue_shipment",
          severity: "urgent",
          state: "new",
          entityType: "shipment",
          entityId: shipment.id,
          deliveryId: shipment.id,
          entityLabel: shipment.trackingNumber,
          clientName: shipment.clientName,
          scheduledDate: scheduledDay,
          triggeredAt: triggeredAt.toISOString(),
          ageHours: hoursSince(triggeredAt, now),
          thresholdValue: 0,
          thresholdUnit: "days",
          lastMilestoneKey: null,
          lastMilestoneAt: null,
          itemName: null,
          acknowledgedAt: null,
          acknowledgedBy: null,
        });
      } else if (scheduledDay <= shiftDate(today, dueSoonDays)) {
        const triggeredAt = dateAtStart(shiftDate(scheduledDay, -dueSoonDays));
        records.push({
          id: exceptionKey("due_soon_shipment", "shipment", shipment.id, triggeredAt),
          type: "due_soon_shipment",
          severity: "warning",
          state: "new",
          entityType: "shipment",
          entityId: shipment.id,
          deliveryId: shipment.id,
          entityLabel: shipment.trackingNumber,
          clientName: shipment.clientName,
          scheduledDate: scheduledDay,
          triggeredAt: triggeredAt.toISOString(),
          ageHours: hoursSince(triggeredAt, now),
          thresholdValue: dueSoonDays,
          thresholdUnit: "days",
          lastMilestoneKey: null,
          lastMilestoneAt: null,
          itemName: null,
          acknowledgedAt: null,
          acknowledgedBy: null,
        });
      }
    }

    // A stalled-milestone alert requires at least one recorded milestone. This
    // avoids treating old shipments with no milestone history as known stalls.
    const latest = latestMilestone.get(shipment.id);
    if (latest && hoursSince(latest.occurredAt, now) >= stalledHours) {
      const triggeredAt = new Date(latest.occurredAt.getTime() + stalledHours * 3_600_000);
      records.push({
        id: exceptionKey("stalled_milestone", "shipment", shipment.id, triggeredAt),
        type: "stalled_milestone",
        severity: "urgent",
        state: "new",
        entityType: "shipment",
        entityId: shipment.id,
        deliveryId: shipment.id,
        entityLabel: shipment.trackingNumber,
        clientName: shipment.clientName,
        scheduledDate: isIsoDate(scheduledDay) ? scheduledDay : null,
        triggeredAt: triggeredAt.toISOString(),
        ageHours: hoursSince(triggeredAt, now),
        thresholdValue: stalledHours,
        thresholdUnit: "hours",
        lastMilestoneKey: latest.milestoneKey,
        lastMilestoneAt: latest.occurredAt.toISOString(),
        itemName: null,
        acknowledgedAt: null,
        acknowledgedBy: null,
      });
    }
  }

  const pendingReturns = await db.select({
    id: shipmentReturnsTable.id,
    deliveryId: shipmentReturnsTable.deliveryId,
    itemName: shipmentReturnsTable.itemName,
    createdAt: shipmentReturnsTable.createdAt,
  }).from(shipmentReturnsTable)
    .where(eq(shipmentReturnsTable.conditionStatus, "pending_inspection"))
    .orderBy(shipmentReturnsTable.id)
    .limit(MAX_PENDING_RETURNS + 1);
  if (pendingReturns.length > MAX_PENDING_RETURNS) throw new ExceptionDataLimitError();

  const returnDeliveryIds = [...new Set(pendingReturns.map((entry) => entry.deliveryId))];
  const returnDeliveries = returnDeliveryIds.length
    ? await db.select({
        id: deliveriesTable.id,
        trackingNumber: deliveriesTable.trackingNumber,
        clientName: deliveriesTable.clientName,
      }).from(deliveriesTable).where(inArray(deliveriesTable.id, returnDeliveryIds))
    : [];
  const returnDeliveryMap = new Map(returnDeliveries.map((delivery) => [delivery.id, delivery]));

  for (const entry of pendingReturns) {
    const triggeredAt = new Date(entry.createdAt.getTime() + returnApprovalHours * 3_600_000);
    if (now < triggeredAt) continue;
    const delivery = returnDeliveryMap.get(entry.deliveryId);
    records.push({
      id: exceptionKey("return_approval_overdue", "return", entry.id, triggeredAt),
      type: "return_approval_overdue",
      severity: "urgent",
      state: "new",
      entityType: "return",
      entityId: entry.id,
      deliveryId: entry.deliveryId,
      entityLabel: `${delivery?.trackingNumber ?? `Shipment ${entry.deliveryId}`} · Return ${entry.id}`,
      clientName: delivery?.clientName ?? null,
      scheduledDate: null,
      triggeredAt: triggeredAt.toISOString(),
      ageHours: hoursSince(triggeredAt, now),
      thresholdValue: returnApprovalHours,
      thresholdUnit: "hours",
      lastMilestoneKey: null,
      lastMilestoneAt: null,
      itemName: entry.itemName,
      acknowledgedAt: null,
      acknowledgedBy: null,
    });
  }

  const failures = await db.select({
    id: deliveryFailuresTable.id,
    deliveryId: deliveryFailuresTable.deliveryId,
    reason: deliveryFailuresTable.reason,
    occurredAt: deliveryFailuresTable.occurredAt,
    trackingNumber: deliveriesTable.trackingNumber,
    clientName: deliveriesTable.clientName,
    scheduledDate: deliveriesTable.scheduledDate,
  }).from(deliveryFailuresTable)
    .innerJoin(deliveriesTable, eq(deliveriesTable.id, deliveryFailuresTable.deliveryId))
    .where(inArray(deliveriesTable.status, ["pending", "in_transit"]))
    .orderBy(desc(deliveryFailuresTable.occurredAt))
    .limit(MAX_DELIVERY_FAILURES + 1);
  if (failures.length > MAX_DELIVERY_FAILURES) throw new ExceptionDataLimitError();
  for (const failure of failures) {
    records.push({
      id: exceptionKey("failed_delivery", "delivery_failure", failure.id, failure.occurredAt),
      type: "failed_delivery",
      severity: "urgent",
      state: "new",
      entityType: "delivery_failure",
      entityId: failure.id,
      deliveryId: failure.deliveryId,
      entityLabel: `${failure.trackingNumber} · Failed delivery`,
      clientName: failure.clientName,
      scheduledDate: failure.scheduledDate ?? null,
      triggeredAt: failure.occurredAt.toISOString(),
      ageHours: hoursSince(failure.occurredAt, now),
      thresholdValue: 0,
      thresholdUnit: "hours",
      lastMilestoneKey: "failed_delivery",
      lastMilestoneAt: failure.occurredAt.toISOString(),
      itemName: failure.reason,
      acknowledgedAt: null,
      acknowledgedBy: null,
    });
  }

  return records;
}

function summarize(records: ExceptionRecord[]) {
  return {
    total: records.length,
    overdueShipments: records.filter((record) => record.type === "overdue_shipment").length,
    dueSoonShipments: records.filter((record) => record.type === "due_soon_shipment").length,
    stalledMilestones: records.filter((record) => record.type === "stalled_milestone").length,
    returnApprovalsOverdue: records.filter((record) => record.type === "return_approval_overdue").length,
    failedDeliveries: records.filter((record) => record.type === "failed_delivery").length,
    newCount: records.filter((record) => record.state === "new").length,
    acknowledgedCount: records.filter((record) => record.state === "acknowledged").length,
  };
}

router.get("/exceptions", async (req, res): Promise<void> => {
  const parsed = ListExceptionsQueryParams.safeParse(req.query);
  if (!parsed.success || typeof parsed.data.today !== "string" || !isIsoDate(parsed.data.today)) {
    res.status(400).json({ error: "Invalid exception queue filters" });
    return;
  }

  try {
    const { today, type, state, search, limit, offset } = parsed.data;
    const active = await buildActiveExceptions(today);
    const keys = active.map((record) => record.id);
    const acknowledgements = keys.length
      ? await db.select({
          exceptionKey: exceptionAcknowledgementsTable.exceptionKey,
          acknowledgedAt: exceptionAcknowledgementsTable.acknowledgedAt,
          firstName: usersTable.firstName,
          lastName: usersTable.lastName,
          username: usersTable.username,
        }).from(exceptionAcknowledgementsTable)
          .leftJoin(usersTable, eq(usersTable.id, exceptionAcknowledgementsTable.acknowledgedBy))
          .where(inArray(exceptionAcknowledgementsTable.exceptionKey, keys))
      : [];
    const ackMap = new Map(acknowledgements.map((ack) => [
      ack.exceptionKey,
      {
        acknowledgedAt: ack.acknowledgedAt.toISOString(),
        acknowledgedBy: [ack.firstName, ack.lastName].filter(Boolean).join(" ").trim() || ack.username || null,
      },
    ]));
    const current = active.map((record) => {
      const ack = ackMap.get(record.id);
      return {
        ...record,
        state: ack ? "acknowledged" as const : "new" as const,
        acknowledgedAt: ack?.acknowledgedAt ?? null,
        acknowledgedBy: ack?.acknowledgedBy ?? null,
      };
    });
    const summary = summarize(current);
    const normalizedSearch = search?.trim().toLocaleLowerCase();
    const filtered = current.filter((record) =>
      (!type || record.type === type)
      && (!state || record.state === state)
      && (!normalizedSearch || [
        record.entityLabel,
        record.clientName ?? "",
        record.itemName ?? "",
        record.lastMilestoneKey ?? "",
      ].some((value) => value.toLocaleLowerCase().includes(normalizedSearch))),
    );

    res.json(ListExceptionsResponse.parse({
      items: filtered.slice(offset, offset + limit),
      summary,
      total: filtered.length,
      limit,
      offset,
    }));
  } catch (err) {
    if (err instanceof ExceptionDataLimitError) {
      res.status(503).json({ error: "The exception queue exceeds the safe processing limit" });
      return;
    }
    req.log.error({ err }, "Exception queue query failed");
    res.status(500).json({ error: "Unable to load the exception queue" });
  }
});

router.post("/exceptions/:exceptionKey/acknowledge", async (req, res): Promise<void> => {
  const rawKey = Array.isArray(req.params.exceptionKey) ? req.params.exceptionKey[0] : req.params.exceptionKey;
  const parsedKey = AcknowledgeExceptionParams.safeParse({ exceptionKey: rawKey });
  const parsedBody = AcknowledgeExceptionBody.safeParse(req.body);
  const userId = req.user?.id;
  const today = parsedBody.success ? parsedBody.data.today : "";
  const utcToday = new Date().toISOString().slice(0, 10);
  const requestedDate = isIsoDate(today) ? dateAtStart(today).getTime() : Number.NaN;
  const utcDate = dateAtStart(utcToday).getTime();
  if (!parsedKey.success || !parsedBody.success || !userId
    || Math.abs(requestedDate - utcDate) > 86_400_000) {
    res.status(userId ? 400 : 401).json({ error: "Invalid exception acknowledgement" });
    return;
  }

  try {
    const active = await buildActiveExceptions(today);
    const exception = active.find((record) => record.id === parsedKey.data.exceptionKey);
    if (!exception) {
      res.status(404).json({ error: "This exception is no longer active" });
      return;
    }

    const acknowledgement = await db.transaction(async (tx) => {
      const [existing] = await tx.select()
        .from(exceptionAcknowledgementsTable)
        .where(eq(exceptionAcknowledgementsTable.exceptionKey, exception.id))
        .limit(1);
      if (existing) return existing;

      const [created] = await tx.insert(exceptionAcknowledgementsTable).values({
        exceptionKey: exception.id,
        exceptionType: exception.type,
        entityType: exception.entityType,
        entityId: exception.entityId,
        deliveryId: exception.deliveryId,
        acknowledgedBy: userId,
      }).onConflictDoNothing({ target: exceptionAcknowledgementsTable.exceptionKey }).returning();
      if (!created) {
        const [concurrent] = await tx.select()
          .from(exceptionAcknowledgementsTable)
          .where(eq(exceptionAcknowledgementsTable.exceptionKey, exception.id))
          .limit(1);
        if (!concurrent) throw new Error("Acknowledgement could not be saved");
        return concurrent;
      }

      await tx.insert(auditEventsTable).values({
        actorUserId: userId,
        action: "exception.acknowledged",
        entityType: "exception",
        entityId: exception.entityId,
        entityKey: exception.id,
        entityLabel: exception.entityLabel,
        relatedEntityType: exception.entityType === "return" || exception.entityType === "delivery_failure" ? "shipment" : null,
        relatedEntityId: exception.entityType === "return" || exception.entityType === "delivery_failure" ? exception.deliveryId : null,
        relatedEntityLabel: exception.entityType === "return" || exception.entityType === "delivery_failure" ? exception.entityLabel.split(" · ")[0] ?? null : null,
        details: { exceptionType: exception.type },
      });
      return created;
    });

    const [actor] = await db.select({
      firstName: usersTable.firstName,
      lastName: usersTable.lastName,
      username: usersTable.username,
    }).from(usersTable).where(eq(usersTable.id, acknowledgement.acknowledgedBy ?? userId)).limit(1);
    res.json(AcknowledgeExceptionResponse.parse({
      exceptionKey: acknowledgement.exceptionKey,
      acknowledgedAt: acknowledgement.acknowledgedAt,
      acknowledgedBy: [actor?.firstName, actor?.lastName].filter(Boolean).join(" ").trim() || actor?.username || "—",
    }));
  } catch (err) {
    if (err instanceof ExceptionDataLimitError) {
      res.status(503).json({ error: "The exception queue exceeds the safe processing limit" });
      return;
    }
    req.log.error({ err }, "Exception acknowledgement failed");
    res.status(500).json({ error: "Unable to acknowledge this exception" });
  }
});

router.get("/admin/exception-sla", async (req, res): Promise<void> => {
  try {
    const rules = await loadRules();
    res.json(GetExceptionSlaRulesResponse.parse({
      rules: SLA_RULE_KEYS.map((ruleKey) => ({
        ruleKey,
        thresholdValue: rules.get(ruleKey)!.thresholdValue,
        thresholdUnit: ruleUnit(ruleKey),
        updatedAt: rules.get(ruleKey)!.updatedAt,
      })),
    }));
  } catch (err) {
    req.log.error({ err }, "Exception SLA settings query failed");
    res.status(500).json({ error: "Unable to load exception SLA settings" });
  }
});

router.put("/admin/exception-sla", async (req, res): Promise<void> => {
  const parsed = UpdateExceptionSlaRulesBody.safeParse(req.body);
  const userId = req.user?.id;
  if (!parsed.success || !userId) {
    res.status(parsed.success ? 401 : 400).json({ error: "Invalid exception SLA settings" });
    return;
  }
  const rules = parsed.data.rules;
  const keys = rules.map((rule) => rule.ruleKey);
  if (new Set(keys).size !== SLA_RULE_KEYS.length
    || SLA_RULE_KEYS.some((key) => !keys.includes(key))
    || rules.some((rule) => rule.ruleKey === "due_soon" && rule.thresholdValue > 30)) {
    res.status(400).json({ error: "Provide one valid value for each SLA threshold" });
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const previous = await tx.select().from(exceptionSlaRulesTable);
      const previousByKey = new Map(previous.map((rule) => [rule.ruleKey, rule.thresholdValue]));
      const updatedAt = new Date();
      for (const rule of rules) {
        await tx.insert(exceptionSlaRulesTable).values({
          ruleKey: rule.ruleKey,
          thresholdValue: rule.thresholdValue,
          updatedBy: userId,
          updatedAt,
        }).onConflictDoUpdate({
          target: exceptionSlaRulesTable.ruleKey,
          set: { thresholdValue: rule.thresholdValue, updatedBy: userId, updatedAt },
        });
      }

      const details: Record<string, number | null> = {};
      for (const rule of rules) {
        details[`${rule.ruleKey}.previous`] = previousByKey.get(rule.ruleKey) ?? null;
        details[`${rule.ruleKey}.current`] = rule.thresholdValue;
      }
      await tx.insert(auditEventsTable).values({
        actorUserId: userId,
        action: "exception.sla_rules_updated",
        entityType: "exception",
        entityId: 0,
        entityKey: "exception-sla-rules",
        entityLabel: "Exception SLA rules",
        details,
      });
      return tx.select().from(exceptionSlaRulesTable).orderBy(exceptionSlaRulesTable.ruleKey);
    });
    const updated = await result;
    res.json(UpdateExceptionSlaRulesResponse.parse({
      rules: SLA_RULE_KEYS.map((ruleKey) => ({
        ruleKey,
        thresholdValue: updated.find((row) => row.ruleKey === ruleKey)!.thresholdValue,
        thresholdUnit: ruleUnit(ruleKey),
        updatedAt: updated.find((row) => row.ruleKey === ruleKey)!.updatedAt,
      })),
    }));
  } catch (err) {
    req.log.error({ err }, "Exception SLA settings update failed");
    res.status(500).json({ error: "Unable to update exception SLA settings" });
  }
});

export default router;
