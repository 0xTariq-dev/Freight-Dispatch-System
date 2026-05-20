import { Router, type IRouter } from "express";
import { eq, count, sql } from "drizzle-orm";
import { db, clientsTable, deliveriesTable } from "@workspace/db";
import type { DeliveryLineItemRecord } from "@workspace/db";

const router: IRouter = Router();

router.get("/dashboard/stats", async (_req, res): Promise<void> => {
  const [clientCount] = await db.select({ count: count() }).from(clientsTable);
  const deliveryCounts = await db
    .select({ status: deliveriesTable.status, count: count() })
    .from(deliveriesTable)
    .groupBy(deliveriesTable.status);

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const revenueResult = await db
    .select({ total: sql<string>`COALESCE(SUM(total_amount::numeric), 0)` })
    .from(deliveriesTable)
    .where(eq(deliveriesTable.status, "delivered"));

  const monthlyRevenueResult = await db
    .select({ total: sql<string>`COALESCE(SUM(total_amount::numeric), 0)` })
    .from(deliveriesTable)
    .where(
      sql`status = 'delivered' AND created_at >= ${startOfMonth.toISOString()}`,
    );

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
  const results = await db
    .select({
      month: sql<number>`EXTRACT(MONTH FROM created_at)::int`,
      year: sql<number>`EXTRACT(YEAR FROM created_at)::int`,
      revenue: sql<string>`COALESCE(SUM(total_amount::numeric), 0)`,
      deliveryCount: count(),
    })
    .from(deliveriesTable)
    .where(
      sql`status = 'delivered' AND created_at >= NOW() - INTERVAL '12 months'`,
    )
    .groupBy(sql`EXTRACT(YEAR FROM created_at), EXTRACT(MONTH FROM created_at)`)
    .orderBy(sql`EXTRACT(YEAR FROM created_at), EXTRACT(MONTH FROM created_at)`);

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  res.json(
    results.map((r) => ({
      month: r.month,
      year: r.year,
      label: `${monthNames[r.month - 1]} ${r.year}`,
      revenue: parseFloat(r.revenue),
      deliveryCount: Number(r.deliveryCount),
    })),
  );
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

export default router;
