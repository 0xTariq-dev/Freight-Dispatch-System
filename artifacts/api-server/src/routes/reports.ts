import { Router, type IRouter } from "express";
import { gte, lte, and, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { db, deliveriesTable, clientsTable } from "@workspace/db";
import type { DeliveryLineItemRecord } from "@workspace/db";
import ExcelJS from "exceljs";

const router: IRouter = Router();

router.get("/reports/deliveries-excel", async (req, res): Promise<void> => {
  const { from, to, status } = req.query as Record<string, string | undefined>;

  const conditions = [];
  if (from) conditions.push(gte(deliveriesTable.createdAt, new Date(from)));
  if (to) conditions.push(lte(deliveriesTable.createdAt, new Date(to + "T23:59:59Z")));
  if (status) conditions.push(eq(deliveriesTable.status, status));

  const deliveries =
    conditions.length > 0
      ? await db
          .select()
          .from(deliveriesTable)
          .where(and(...conditions))
          .orderBy(deliveriesTable.createdAt)
      : await db.select().from(deliveriesTable).orderBy(deliveriesTable.createdAt);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Freight Manager";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Deliveries");

  sheet.columns = [
    { header: "ID", key: "id", width: 8 },
    { header: "Tracking Number", key: "trackingNumber", width: 22 },
    { header: "Client", key: "clientName", width: 28 },
    { header: "Origin", key: "originAddress", width: 35 },
    { header: "Destination", key: "destinationAddress", width: 35 },
    { header: "Status", key: "status", width: 14 },
    { header: "Total Amount ($)", key: "totalAmount", width: 18 },
    { header: "Scheduled Date", key: "scheduledDate", width: 16 },
    { header: "Delivered At", key: "deliveredAt", width: 22 },
    { header: "Created At", key: "createdAt", width: 22 },
  ];

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center" };
  headerRow.height = 22;

  for (const d of deliveries) {
    sheet.addRow({
      id: d.id,
      trackingNumber: d.trackingNumber,
      clientName: d.clientName,
      originAddress: d.originAddress,
      destinationAddress: d.destinationAddress,
      status: d.status,
      totalAmount: parseFloat(d.totalAmount ?? "0"),
      scheduledDate: d.scheduledDate,
      deliveredAt: d.deliveredAt ? d.deliveredAt.toISOString() : "",
      createdAt: d.createdAt.toISOString(),
    });
  }

  // Alternate row coloring
  for (let i = 2; i <= sheet.rowCount; i++) {
    const row = sheet.getRow(i);
    if (i % 2 === 0) {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F4FA" } };
    }
  }

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="deliveries-report-${Date.now()}.xlsx"`);

  await workbook.xlsx.write(res);
  res.end();
});

router.get("/reports/clients-excel", async (_req, res): Promise<void> => {
  const clients = await db.select().from(clientsTable).orderBy(clientsTable.name);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Freight Manager";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Clients");

  sheet.columns = [
    { header: "ID", key: "id", width: 8 },
    { header: "Name", key: "name", width: 28 },
    { header: "Company", key: "company", width: 28 },
    { header: "Email", key: "email", width: 30 },
    { header: "Phone", key: "phone", width: 18 },
    { header: "Address", key: "address", width: 40 },
    { header: "Notes", key: "notes", width: 40 },
    { header: "Created At", key: "createdAt", width: 22 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center" };
  headerRow.height = 22;

  for (const c of clients) {
    sheet.addRow({
      id: c.id,
      name: c.name,
      company: c.company ?? "",
      email: c.email,
      phone: c.phone,
      address: c.address,
      notes: c.notes ?? "",
      createdAt: c.createdAt.toISOString(),
    });
  }

  for (let i = 2; i <= sheet.rowCount; i++) {
    const row = sheet.getRow(i);
    if (i % 2 === 0) {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F4FA" } };
    }
  }

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="clients-report-${Date.now()}.xlsx"`);

  await workbook.xlsx.write(res);
  res.end();
});

export default router;
