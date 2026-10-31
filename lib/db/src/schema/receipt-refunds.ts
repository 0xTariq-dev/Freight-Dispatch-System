import { pgTable, serial, integer, text, numeric, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const receiptRefundsTable = pgTable("receipt_refunds", {
  id: serial("id").primaryKey(),
  receiptId: integer("receipt_id").notNull(),
  returnId: integer("return_id").notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("receipt_refunds_return_unique").on(table.returnId),
  index("receipt_refunds_receipt_idx").on(table.receiptId),
]);

export const insertReceiptRefundSchema = createInsertSchema(receiptRefundsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertReceiptRefund = z.infer<typeof insertReceiptRefundSchema>;
export type ReceiptRefund = typeof receiptRefundsTable.$inferSelect;
