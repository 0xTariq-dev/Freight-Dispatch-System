import { Router, type IRouter } from "express";
import { gte, lte, and, eq, inArray, sum } from "drizzle-orm";
import { db, deliveriesTable, clientsTable, shipmentReturnsTable, receiptRefundsTable } from "@workspace/db";
import ExcelJS from "exceljs";

const router: IRouter = Router();

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

router.get("/reports/deliveries-excel", async (req, res): Promise<void> => {
  try {
    const { from, to, status } = req.query as Record<string, string | undefined>;

    const conditions = [];

    const fromDate = parseDate(from);
    if (fromDate) conditions.push(gte(deliveriesTable.createdAt, fromDate));

    const toDate = parseDate(to);
    if (toDate) {
      const endOfDay = new Date(toDate);
      endOfDay.setUTCHours(23, 59, 59, 999);
      conditions.push(lte(deliveriesTable.createdAt, endOfDay));
    }

    if (status) conditions.push(eq(deliveriesTable.status, status));

    const deliveries =
      conditions.length > 0
        ? await db
            .select()
            .from(deliveriesTable)
            .where(and(...conditions))
            .orderBy(deliveriesTable.createdAt)
        : await db.select().from(deliveriesTable).orderBy(deliveriesTable.createdAt);
    const refundRows = deliveries.length
      ? await db.select({
          deliveryId: shipmentReturnsTable.deliveryId,
          amount: sum(receiptRefundsTable.amount),
        }).from(receiptRefundsTable)
          .innerJoin(shipmentReturnsTable, eq(receiptRefundsTable.returnId, shipmentReturnsTable.id))
          .where(inArray(shipmentReturnsTable.deliveryId, deliveries.map(({ id }) => id)))
          .groupBy(shipmentReturnsTable.deliveryId)
      : [];
    const refundsByDelivery = new Map(refundRows.map((row) => [row.deliveryId, Number(row.amount ?? 0)]));

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "مدير الشحن";

    const sheet = workbook.addWorksheet("الشحنات");

    sheet.columns = [
      { header: "رقم", key: "id", width: 8 },
      { header: "رقم التتبع", key: "trackingNumber", width: 22 },
      { header: "العميل", key: "clientName", width: 28 },
      { header: "عنوان الإرسال", key: "originAddress", width: 35 },
      { header: "عنوان التسليم", key: "destinationAddress", width: 35 },
      { header: "الحالة", key: "status", width: 14 },
      { header: "المبلغ الإجمالي (ج.م)", key: "totalAmount", width: 20 },
      { header: "المبالغ المستردة (ج.م)", key: "refundedAmount", width: 22 },
      { header: "الإيراد الصافي (ج.م)", key: "netRevenue", width: 20 },
      { header: "تاريخ الجدول", key: "scheduledDate", width: 16 },
      { header: "تاريخ التسليم", key: "deliveredAt", width: 22 },
      { header: "تاريخ الإنشاء", key: "createdAt", width: 22 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };
    headerRow.alignment = { vertical: "middle", horizontal: "center" };
    headerRow.height = 22;

    const statusMap: Record<string, string> = {
      pending: "قيد الانتظار",
      in_transit: "في الطريق",
      delivered: "تم التسليم",
      cancelled: "ملغاة",
    };

    for (const d of deliveries) {
      const refundAmount = refundsByDelivery.get(d.id) ?? 0;
      const grossAmount = Number(d.totalAmount ?? 0);
      sheet.addRow({
        id: d.id,
        trackingNumber: d.trackingNumber,
        clientName: d.clientName,
        originAddress: d.originAddress,
        destinationAddress: d.destinationAddress,
        status: statusMap[d.status] ?? d.status,
        totalAmount: grossAmount,
        refundedAmount: refundAmount,
        netRevenue: d.status === "delivered" ? Math.max(0, grossAmount - refundAmount) : 0,
        scheduledDate: d.scheduledDate,
        deliveredAt: d.deliveredAt ? d.deliveredAt.toISOString() : "",
        createdAt: d.createdAt.toISOString(),
      });
    }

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
  } catch (err) {
    req.log.error(err, "deliveries-excel export failed");
    if (!res.headersSent) {
      res.status(500).json({ error: "فشل تصدير الملف" });
    }
  }
});

router.get("/reports/clients-excel", async (req, res): Promise<void> => {
  try {
    const clients = await db.select().from(clientsTable).orderBy(clientsTable.name);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "مدير الشحن";

    const sheet = workbook.addWorksheet("العملاء");

    sheet.columns = [
      { header: "رقم", key: "id", width: 8 },
      { header: "الاسم", key: "name", width: 28 },
      { header: "الشركة", key: "company", width: 28 },
      { header: "البريد الإلكتروني", key: "email", width: 30 },
      { header: "الهاتف", key: "phone", width: 18 },
      { header: "العنوان", key: "address", width: 40 },
      { header: "ملاحظات", key: "notes", width: 40 },
      { header: "تاريخ الإنشاء", key: "createdAt", width: 22 },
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
  } catch (err) {
    req.log.error(err, "clients-excel export failed");
    if (!res.headersSent) {
      res.status(500).json({ error: "فشل تصدير الملف" });
    }
  }
});

export default router;
