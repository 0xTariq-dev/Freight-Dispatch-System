import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export type AuditEventDetails = Record<string, string | number | boolean | null | string[]>;

export const auditEventsTable = pgTable("audit_events", {
  id: serial("id").primaryKey(),
  actorUserId: varchar("actor_user_id").references(() => usersTable.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id").notNull(),
  entityKey: text("entity_key"),
  entityLabel: text("entity_label").notNull(),
  relatedEntityType: text("related_entity_type"),
  relatedEntityId: integer("related_entity_id"),
  relatedEntityLabel: text("related_entity_label"),
  details: jsonb("details").$type<AuditEventDetails>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("audit_events_created_at_idx").on(table.createdAt),
  index("audit_events_entity_idx").on(table.entityType, table.entityId),
  index("audit_events_actor_idx").on(table.actorUserId),
]);

export const insertAuditEventSchema = createInsertSchema(auditEventsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertAuditEvent = z.infer<typeof insertAuditEventSchema>;
export type AuditEvent = typeof auditEventsTable.$inferSelect;
