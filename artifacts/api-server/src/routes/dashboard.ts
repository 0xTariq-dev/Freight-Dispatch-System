import { Router, type IRouter } from "express";
import { count, desc, eq, sql } from "drizzle-orm";
import { db, pool, clientsTable, deliveriesTable } from "@workspace/db";
import type { DeliveryLineItemRecord } from "@workspace/db";
import { GetDashboardOperationsQueryParams } from "@workspace/api-zod";
import { logger } from "../lib/logger";

const router: IRouter = Router();

function formatDelivery(d: typeof deliveriesTable.$inferSelect) {
  return {
    id: d.id,
    trackingNumber: d.trackingNumber,
    clientId: d.clientId,
    clientName: d.clientName,
    originAddress: d.originAddress,
    destinationAddress: d.destinationAddress,
    status: d.status,
    totalAmount: Number(d.totalAmount ?? "0"),
    notes: d.notes ?? null,
    scheduledDate: d.scheduledDate,
    deliveredAt: d.deliveredAt?.toISOString() ?? null,
    lineItems: (d.lineItems as DeliveryLineItemRecord[]) ?? [],
    createdAt: d.createdAt.toISOString(),
  };
}

function shiftIsoDate(value: string, days: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

router.get("/dashboard/stats", async (_req, res): Promise<void> => {
  const [clientCount] = await db.select({ count: count() }).from(clientsTable);
  const deliveryCounts = await db
    .select({ status: deliveriesTable.status, count: count() })
    .from(deliveriesTable)
    .groupBy(deliveriesTable.status);

  const revenueResult = await db
    .select({ total: sql<string>`COALESCE(SUM(total_amount::numeric), 0)` })
    .from(deliveriesTable)
    .where(eq(deliveriesTable.status, "delivered"));

  const monthlyRevenueResult = await db
    .select({ total: sql<string>`COALESCE(SUM(total_amount::numeric), 0)` })
    .from(deliveriesTable)
    .where(sql`status = 'delivered' AND delivered_at >= date_trunc('month', NOW())`);

  const statusMap: Record<string, number> = {};
  for (const row of deliveryCounts) {
    statusMap[row.status] = Number(row.count);
  }

  const totalDeliveries = Object.values(statusMap).reduce((a, b) => a + b, 0);

  res.json({
    totalClients: Number(clientCount.count),
    totalDeliveries,
    activeDeliveries: (statusMap["in_transit"] ?? 0),
    completedDeliveries: (statusMap["delivered"] ?? 0),
    pendingDeliveries: (statusMap["pending"] ?? 0),
    cancelledDeliveries: (statusMap["cancelled"] ?? 0),
    totalRevenue: parseFloat(revenueResult[0]?.total ?? "0"),
    monthlyRevenue: parseFloat(monthlyRevenueResult[0]?.total ?? "0"),
  });
});

router.get("/dashboard/recent-deliveries", async (_req, res): Promise<void> => {
  const results = await db
    .select()
    .from(deliveriesTable)
    .orderBy(sql`${deliveriesTable.createdAt} DESC`)
    .limit(10);

  res.json(
    results.map((d) => ({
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
      lineItems: (d.lineItems as DeliveryLineItemRecord[]) ?? [],
      createdAt: d.createdAt.toISOString(),
    })),
  );
});

router.get("/dashboard/revenue-by-month", async (_req, res): Promise<void> => {
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  try {
    const { rows } = await pool.query<{
      month: number;
      year: number;
      revenue: string;
      delivery_count: number;
    }>(`
      WITH months AS (
        SELECT generate_series(
          date_trunc('month', NOW()) - INTERVAL '11 months',
          date_trunc('month', NOW()),
          INTERVAL '1 month'
        ) AS month_start
      ),
      monthly AS (
        SELECT
          date_trunc('month', delivered_at) AS month_start,
          SUM(total_amount::numeric) AS revenue,
          COUNT(*)::int AS delivery_count
        FROM deliveries
        WHERE status = 'delivered'
          AND delivered_at >= date_trunc('month', NOW()) - INTERVAL '11 months'
        GROUP BY date_trunc('month', delivered_at)
      )
      SELECT
        EXTRACT(MONTH FROM months.month_start)::int AS month,
        EXTRACT(YEAR FROM months.month_start)::int AS year,
        COALESCE(monthly.revenue, 0)::text AS revenue,
        COALESCE(monthly.delivery_count, 0)::int AS delivery_count
      FROM months
      LEFT JOIN monthly USING (month_start)
      ORDER BY months.month_start
    `);

    res.json(rows.map((row) => ({
      month: row.month,
      year: row.year,
      label: `${monthNames[row.month - 1]} ${row.year}`,
      revenue: Number(row.revenue),
      deliveryCount: row.delivery_count,
    })));
  } catch (err) {
    logger.error({ err }, "Dashboard revenue query failed");
    res.status(500).json({ error: "Unable to load dashboard revenue" });
  }
});

router.get("/dashboard/delivery-status-breakdown", async (_req, res): Promise<void> => {
  const results = await db
    .select({ status: deliveriesTable.status, count: count() })
    .from(deliveriesTable)
    .groupBy(deliveriesTable.status);

  const breakdown: Record<string, number> = {
    pending: 0,
    in_transit: 0,
    delivered: 0,
    cancelled: 0,
  };

  for (const row of results) {
    breakdown[row.status] = Number(row.count);
  }

  res.json(breakdown);
});

router.get("/dashboard/pipeline", async (_req, res): Promise<void> => {
  try {
    const statuses = ["pending", "in_transit", "delivered", "cancelled"] as const;
    const results = await Promise.all(
      statuses.map((status) =>
        db
          .select()
          .from(deliveriesTable)
          .where(eq(deliveriesTable.status, status))
          .orderBy(
            status === "delivered" || status === "cancelled"
              ? desc(deliveriesTable.updatedAt)
              : deliveriesTable.scheduledDate,
          )
          .limit(8),
      ),
    );

    res.json(results.flat().map(formatDelivery));
  } catch (err) {
    logger.error({ err }, "Dashboard pipeline query failed");
    res.status(500).json({ error: "Unable to load dashboard pipeline" });
  }
});

router.get("/dashboard/operations", async (req, res): Promise<void> => {
  const query = GetDashboardOperationsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: "Invalid dashboard date" });
    return;
  }

  const today = query.data.today;
  const parsedToday = new Date(`${today}T00:00:00.000Z`);
  if (
    Number.isNaN(parsedToday.getTime()) ||
    parsedToday.toISOString().slice(0, 10) !== today
  ) {
    res.status(400).json({ error: "Invalid dashboard date" });
    return;
  }

  const dueThrough = shiftIsoDate(today, 7);
  const performanceStart = shiftIsoDate(today, -29);

  try {
    const [overdueResult, dueSoonResult, performanceResult, watchlist] =
      await Promise.all([
        db
          .select({ count: sql<number>`COUNT(*)` })
          .from(deliveriesTable)
          .where(sql`status IN ('pending', 'in_transit') AND scheduled_date::date < ${today}::date`),
        db
          .select({ count: sql<number>`COUNT(*)` })
          .from(deliveriesTable)
          .where(sql`status IN ('pending', 'in_transit') AND scheduled_date::date BETWEEN ${today}::date AND ${dueThrough}::date`),
        db
          .select({
            completed: sql<number>`COUNT(*)`,
            onTime: sql<number>`COUNT(*) FILTER (WHERE delivered_at::date <= scheduled_date::date)`,
            late: sql<number>`COUNT(*) FILTER (WHERE delivered_at::date > scheduled_date::date)`,
          })
          .from(deliveriesTable)
          .where(sql`status = 'delivered' AND delivered_at::date BETWEEN ${performanceStart}::date AND ${today}::date`),
        db
          .select()
          .from(deliveriesTable)
          .where(sql`status IN ('pending', 'in_transit') AND scheduled_date::date <= ${dueThrough}::date`)
          .orderBy(deliveriesTable.scheduledDate)
          .limit(12),
      ]);

    const performance = performanceResult[0];
    const completed = Number(performance?.completed ?? 0);
    const onTime = Number(performance?.onTime ?? 0);
    const late = Number(performance?.late ?? 0);

    res.json({
      today,
      overdueCount: Number(overdueResult[0]?.count ?? 0),
      dueSoonCount: Number(dueSoonResult[0]?.count ?? 0),
      completedLast30Days: completed,
      onTimeLast30Days: onTime,
      lateLast30Days: late,
      onTimeRate: completed === 0 ? 0 : Math.round((onTime / completed) * 1000) / 10,
      watchlist: watchlist.map(formatDelivery),
    });
  } catch (err) {
    logger.error({ err }, "Dashboard operations query failed");
    res.status(500).json({ error: "Unable to load dashboard operations" });
  }
});

router.get("/dashboard/top-clients", async (_req, res): Promise<void> => {
  try {
    const results = await db
      .select({
        clientId: deliveriesTable.clientId,
        clientName: deliveriesTable.clientName,
        shipmentCount: count(),
        deliveredRevenue: sql<string>`COALESCE(SUM(CASE WHEN status = 'delivered' THEN total_amount::numeric ELSE 0 END), 0)`,
        activeDeliveries: sql<number>`COUNT(*) FILTER (WHERE status IN ('pending', 'in_transit'))`,
      })
      .from(deliveriesTable)
      .groupBy(deliveriesTable.clientId, deliveriesTable.clientName)
      .orderBy(
        desc(sql`COALESCE(SUM(CASE WHEN status = 'delivered' THEN total_amount::numeric ELSE 0 END), 0)`),
        desc(count()),
      )
      .limit(5);

    res.json(
      results.map((row) => ({
        ...row,
        deliveredRevenue: Number(row.deliveredRevenue),
        activeDeliveries: Number(row.activeDeliveries),
      })),
    );
  } catch (err) {
    logger.error({ err }, "Dashboard top-client query failed");
    res.status(500).json({ error: "Unable to load dashboard clients" });
  }
});

export default router;
