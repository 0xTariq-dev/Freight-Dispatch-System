import { pgTable, text, serial, timestamp, numeric, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export type DeliveryLineItemRecord = {
  itemId: number;
  itemName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  sourceDeliveryId?: number;
  sourceLineItemIndex?: number;
};

export const deliveriesTable = pgTable("deliveries", {
  id: serial("id").primaryKey(),
  trackingNumber: text("tracking_number").notNull().unique(),
  clientId: integer("client_id").notNull(),
  assignedDriverId: text("assigned_driver_id").references(() => usersTable.id, { onDelete: "set null" }),
  clientName: text("client_name").notNull(),
  originAddress: text("origin_address").notNull(),
  destinationAddress: text("destination_address").notNull(),
  status: text("status").notNull().default("pending"),
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  scheduledDate: text("scheduled_date").notNull(),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  lineItems: jsonb("line_items").notNull().default("[]"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertDeliverySchema = createInsertSchema(deliveriesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDelivery = z.infer<typeof insertDeliverySchema>;
export type Delivery = typeof deliveriesTable.$inferSelect;
