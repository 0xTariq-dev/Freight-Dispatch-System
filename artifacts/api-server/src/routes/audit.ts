import { Router, type IRouter } from "express";
import { and, count, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { db, auditEventsTable, usersTable } from "@workspace/db";
import { ListAuditEventsQueryParams, ListAuditEventsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/audit/events", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const userId = req.user?.id;
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const [user] = await db.select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.id, userId));
  if (user?.role !== "admin") {
    res.status(403).json({ error: "Administrator access is required" });
    return;
  }

  const parsed = ListAuditEventsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid audit history filter" });
    return;
  }
  const page = parsed.data.page ?? 1;
  const pageSize = parsed.data.pageSize ?? 25;
  const search = parsed.data.search?.trim();
  if (parsed.data.from && parsed.data.to && parsed.data.from > parsed.data.to) {
    res.status(400).json({ error: "The start date must not be after the end date" });
    return;
  }

  const conditions = [];
  if (parsed.data.action) conditions.push(eq(auditEventsTable.action, parsed.data.action));
  if (parsed.data.entityType) conditions.push(eq(auditEventsTable.entityType, parsed.data.entityType));
  if (parsed.data.from) {
    conditions.push(gte(auditEventsTable.createdAt, new Date(`${parsed.data.from}T00:00:00.000Z`)));
  }
  if (parsed.data.to) {
    conditions.push(lte(auditEventsTable.createdAt, new Date(`${parsed.data.to}T23:59:59.999Z`)));
  }
  if (search) {
    const escaped = search.replace(/[\\%_]/g, "\\$&");
    const pattern = `%${escaped}%`;
    conditions.push(or(
      ilike(auditEventsTable.entityLabel, pattern),
      ilike(auditEventsTable.action, pattern),
      ilike(usersTable.username, pattern),
      ilike(sql<string>`concat_ws(' ', ${usersTable.firstName}, ${usersTable.lastName})`, pattern),
    )!);
  }
  const where = conditions.length ? and(...conditions) : undefined;

  try {
    const startedAt = Date.now();
    const countQuery = search
      ? db.select({ total: count() })
        .from(auditEventsTable)
        .leftJoin(usersTable, eq(usersTable.id, auditEventsTable.actorUserId))
        .where(where)
      : db.select({ total: count() })
        .from(auditEventsTable)
        .where(where);
    const rowsQuery = db.select({
        id: auditEventsTable.id,
        actorUserId: auditEventsTable.actorUserId,
        username: usersTable.username,
        firstName: usersTable.firstName,
        lastName: usersTable.lastName,
        action: auditEventsTable.action,
        entityType: auditEventsTable.entityType,
        entityId: auditEventsTable.entityId,
        entityLabel: auditEventsTable.entityLabel,
        relatedEntityType: auditEventsTable.relatedEntityType,
        relatedEntityId: auditEventsTable.relatedEntityId,
        relatedEntityLabel: auditEventsTable.relatedEntityLabel,
        details: auditEventsTable.details,
        createdAt: auditEventsTable.createdAt,
      })
        .from(auditEventsTable)
        .leftJoin(usersTable, eq(usersTable.id, auditEventsTable.actorUserId))
        .where(where)
        .orderBy(desc(auditEventsTable.createdAt), desc(auditEventsTable.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize);
    const [countRows, rows] = await Promise.all([countQuery, rowsQuery]);
    const total = Number(countRows[0]?.total ?? 0);
    req.log.info({ page, pageSize, total, durationMs: Date.now() - startedAt }, "Audit history loaded");
    res.json(ListAuditEventsResponse.parse({
      data: rows.map((row) => ({
        id: row.id,
        actorUserId: row.actorUserId,
        actorName: [row.firstName, row.lastName].filter(Boolean).join(" ") || row.username || "—",
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        entityLabel: row.entityLabel,
        relatedEntityType: row.relatedEntityType,
        relatedEntityId: row.relatedEntityId,
        relatedEntityLabel: row.relatedEntityLabel,
        details: row.details,
        createdAt: row.createdAt.toISOString(),
      })),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    }));
  } catch (err) {
    req.log.error({ err }, "Audit history query failed");
    res.status(500).json({ error: "Unable to load audit history" });
  }
});

export default router;
