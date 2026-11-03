import { customType, doublePrecision, index, integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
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
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  accuracyMeters: doublePrecision("accuracy_meters"),
  gpsOverrideReason: text("gps_override_reason"),
  clientSubmissionId: text("client_submission_id"),
  actorUserId: text("actor_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("delivery_milestones_delivery_idx").on(table.deliveryId, table.occurredAt),
  uniqueIndex("delivery_milestones_submission_unique").on(table.clientSubmissionId)
    .where(sql`${table.clientSubmissionId} is not null`),
]);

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
  signatureObjectKey: text("signature_object_key"),
  photoMimeType: text("photo_mime_type"),
  photoBytes: bytea("photo_bytes"),
  photoObjectKey: text("photo_object_key"),
  submittedBy: text("submitted_by").references(() => usersTable.id, { onDelete: "set null" }),
  correctionReason: text("correction_reason"),
  clientSubmissionId: text("client_submission_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("delivery_proofs_delivery_version_unique").on(table.deliveryId, table.version),
  uniqueIndex("delivery_proofs_submission_unique").on(table.clientSubmissionId)
    .where(sql`${table.clientSubmissionId} is not null`),
  index("delivery_proofs_delivery_idx").on(table.deliveryId, table.createdAt),
]);

export const deliveryFailuresTable = pgTable("delivery_failures", {
  id: serial("id").primaryKey(),
  deliveryId: integer("delivery_id").notNull().references(() => deliveriesTable.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  notes: text("notes"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  accuracyMeters: doublePrecision("accuracy_meters"),
  gpsOverrideReason: text("gps_override_reason"),
  clientSubmissionId: text("client_submission_id").notNull(),
  actorUserId: text("actor_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("delivery_failures_submission_unique").on(table.clientSubmissionId),
  index("delivery_failures_delivery_idx").on(table.deliveryId, table.occurredAt),
]);
