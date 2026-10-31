import { index, integer, pgTable, serial, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { deliveriesTable } from "./deliveries";
import { usersTable } from "./users";

export const exceptionSlaRulesTable = pgTable("exception_sla_rules", {
  ruleKey: text("rule_key").primaryKey(),
  thresholdValue: integer("threshold_value").notNull(),
  updatedBy: varchar("updated_by").references(() => usersTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const exceptionAcknowledgementsTable = pgTable("exception_acknowledgements", {
  id: serial("id").primaryKey(),
  exceptionKey: text("exception_key").notNull(),
  exceptionType: text("exception_type").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id").notNull(),
  deliveryId: integer("delivery_id").notNull().references(() => deliveriesTable.id, { onDelete: "cascade" }),
  acknowledgedBy: varchar("acknowledged_by").references(() => usersTable.id, { onDelete: "set null" }),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("exception_acknowledgements_key_unique").on(table.exceptionKey),
  index("exception_acknowledgements_delivery_idx").on(table.deliveryId, table.acknowledgedAt),
]);

export const insertExceptionSlaRuleSchema = createInsertSchema(exceptionSlaRulesTable).omit({
  createdAt: true,
  updatedAt: true,
});
export const insertExceptionAcknowledgementSchema = createInsertSchema(exceptionAcknowledgementsTable).omit({
  id: true,
  acknowledgedAt: true,
});

export type ExceptionSlaRule = typeof exceptionSlaRulesTable.$inferSelect;
export type InsertExceptionSlaRule = z.infer<typeof insertExceptionSlaRuleSchema>;
export type ExceptionAcknowledgement = typeof exceptionAcknowledgementsTable.$inferSelect;
export type InsertExceptionAcknowledgement = z.infer<typeof insertExceptionAcknowledgementSchema>;
