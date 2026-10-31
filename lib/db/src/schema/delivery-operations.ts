import { customType, index, integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { deliveriesTable } from "./deliveries";
import { usersTable } from "./users";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const deliveryMilestonesTable = pgTable("delivery_milestones", {
  id: serial("id").primaryKey(),
  deliveryId: integer("delivery_id").notNull().references(() => deliveriesTable.id, { onDelete: "cascade" }),
  milestoneKey: text("milestone_key").notNull(),
  locationName: text("location_name"),
  notes: text("notes"),
  actorUserId: text("actor_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("delivery_milestones_delivery_idx").on(table.deliveryId, table.occurredAt)]);

export const insertDeliveryMilestoneSchema = createInsertSchema(deliveryMilestonesTable).omit({
  id: true,
  createdAt: true,
});
export type InsertDeliveryMilestone = z.infer<typeof insertDeliveryMilestoneSchema>;
export type DeliveryMilestone = typeof deliveryMilestonesTable.$inferSelect;

export const deliveryProofsTable = pgTable("delivery_proofs", {
  id: serial("id").primaryKey(),
  deliveryId: integer("delivery_id").notNull().references(() => deliveriesTable.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  recipientName: text("recipient_name").notNull(),
  notes: text("notes"),
  signatureSource: text("signature_source"),
  signatureMimeType: text("signature_mime_type"),
  signatureBytes: bytea("signature_bytes"),
  photoMimeType: text("photo_mime_type"),
  photoBytes: bytea("photo_bytes"),
  submittedBy: text("submitted_by").references(() => usersTable.id, { onDelete: "set null" }),
  correctionReason: text("correction_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("delivery_proofs_delivery_version_unique").on(table.deliveryId, table.version),
  index("delivery_proofs_delivery_idx").on(table.deliveryId, table.createdAt),
]);
