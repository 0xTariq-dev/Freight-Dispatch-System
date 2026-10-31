import { pgTable, serial, integer, text, numeric, timestamp, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const shipmentReturnsTable = pgTable("shipment_returns", {
  id: serial("id").primaryKey(),
  deliveryId: integer("delivery_id").notNull(),
  lineItemIndex: integer("line_item_index").notNull(),
  itemId: integer("item_id").notNull(),
  itemName: text("item_name").notNull(),
  quantity: numeric("quantity", { precision: 12, scale: 3 }).notNull(),
  unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
  subtotal: numeric("subtotal", { precision: 12, scale: 2 }).notNull(),
  notes: text("notes"),
  conditionStatus: text("condition_status").notNull().default("pending_inspection"),
  conditionReviewedAt: timestamp("condition_reviewed_at", { withTimezone: true }),
  conditionReviewedBy: text("condition_reviewed_by"),
  conditionNotes: text("condition_notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("shipment_returns_delivery_line_idx").on(table.deliveryId, table.lineItemIndex),
]);

export const insertShipmentReturnSchema = createInsertSchema(shipmentReturnsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertShipmentReturn = z.infer<typeof insertShipmentReturnSchema>;
export type ShipmentReturn = typeof shipmentReturnsTable.$inferSelect;
