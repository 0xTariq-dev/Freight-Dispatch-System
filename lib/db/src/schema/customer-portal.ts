import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { clientsTable } from "./clients";
import { deliveriesTable } from "./deliveries";
import { usersTable } from "./users";

export const customerPortalAccountsTable = pgTable("customer_portal_accounts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  isActive: boolean("is_active").notNull().default(true),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const customerPortalSessionsTable = pgTable("customer_portal_sessions", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
  accountId: varchar("account_id").references(() => customerPortalAccountsTable.id, { onDelete: "cascade" }),
  guestDeliveryId: integer("guest_delivery_id").references(() => deliveriesTable.id, { onDelete: "cascade" }),
  guestClientId: integer("guest_client_id").references(() => clientsTable.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("customer_portal_sessions_expiry_idx").on(table.expiresAt),
  index("customer_portal_sessions_account_idx").on(table.accountId),
]);

export const customerPortalChallengesTable = pgTable("customer_portal_challenges", {
  id: serial("id").primaryKey(),
  challengeType: text("challenge_type").notNull(),
  trackingNumber: text("tracking_number").notNull(),
  deliveryId: integer("delivery_id").notNull().references(() => deliveriesTable.id, { onDelete: "cascade" }),
  clientId: integer("client_id").notNull().references(() => clientsTable.id, { onDelete: "cascade" }),
  accountId: varchar("account_id").references(() => customerPortalAccountsTable.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  codeHash: varchar("code_hash", { length: 64 }).notNull(),
  sourceIpHash: varchar("source_ip_hash", { length: 64 }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("customer_portal_challenges_expiry_idx").on(table.expiresAt),
  index("customer_portal_challenges_email_idx").on(table.email, table.createdAt),
]);

export const customerPortalAuthTokensTable = pgTable("customer_portal_auth_tokens", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
  accountId: varchar("account_id").notNull().references(() => customerPortalAccountsTable.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("customer_portal_auth_tokens_expiry_idx").on(table.expiresAt)]);

export const customerPortalClientLinksTable = pgTable("customer_portal_client_links", {
  id: serial("id").primaryKey(),
  accountId: varchar("account_id").notNull().references(() => customerPortalAccountsTable.id, { onDelete: "cascade" }),
  clientId: integer("client_id").notNull().references(() => clientsTable.id, { onDelete: "cascade" }),
  approvedBy: varchar("approved_by").references(() => usersTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("customer_portal_client_link_unique").on(table.accountId, table.clientId),
  index("customer_portal_client_links_client_idx").on(table.clientId),
]);

export const customerAccessRequestsTable = pgTable("customer_access_requests", {
  id: serial("id").primaryKey(),
  requestType: text("request_type").notNull(),
  email: text("email").notNull(),
  clientId: integer("client_id").notNull().references(() => clientsTable.id, { onDelete: "cascade" }),
  deliveryId: integer("delivery_id").notNull().references(() => deliveriesTable.id, { onDelete: "cascade" }),
  accountId: varchar("account_id").references(() => customerPortalAccountsTable.id, { onDelete: "set null" }),
  status: text("status").notNull().default("pending"),
  reviewedBy: varchar("reviewed_by").references(() => usersTable.id, { onDelete: "set null" }),
  reviewNote: text("review_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
}, (table) => [
  index("customer_access_requests_status_idx").on(table.status, table.createdAt),
  uniqueIndex("customer_access_requests_pending_unique").on(table.requestType, table.email, table.clientId)
    .where(sql`${table.status} = 'pending'`),
]);

export const customerShipmentRequestsTable = pgTable("customer_shipment_requests", {
  id: serial("id").primaryKey(),
  accountId: varchar("account_id").notNull().references(() => customerPortalAccountsTable.id, { onDelete: "cascade" }),
  clientId: integer("client_id").notNull().references(() => clientsTable.id, { onDelete: "cascade" }),
  deliveryId: integer("delivery_id").notNull().references(() => deliveriesTable.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  status: text("status").notNull().default("pending"),
  reason: text("reason").notNull(),
  lineItemIndices: jsonb("line_item_indices").$type<number[]>().notNull().default([]),
  requestedAddress: text("requested_address"),
  requestedDate: text("requested_date"),
  reviewNote: text("review_note"),
  reviewedBy: varchar("reviewed_by").references(() => usersTable.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  index("customer_shipment_requests_account_idx").on(table.accountId, table.createdAt),
  index("customer_shipment_requests_status_idx").on(table.status, table.createdAt),
]);

export const notificationOutboxTable = pgTable("notification_outbox", {
  id: serial("id").primaryKey(),
  eventKey: text("event_key").notNull().unique(),
  recipientEmail: text("recipient_email").notNull(),
  subject: text("subject").notNull(),
  textBody: text("text_body").notNull(),
  status: text("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  lastErrorCode: text("last_error_code"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
}, (table) => [
  index("notification_outbox_pending_idx").on(table.status, table.nextAttemptAt),
]);

export type CustomerPortalAccount = typeof customerPortalAccountsTable.$inferSelect;
export type CustomerPortalSession = typeof customerPortalSessionsTable.$inferSelect;
export type CustomerPortalChallenge = typeof customerPortalChallengesTable.$inferSelect;
export type CustomerAccessRequest = typeof customerAccessRequestsTable.$inferSelect;
export type CustomerShipmentRequest = typeof customerShipmentRequestsTable.$inferSelect;
export type NotificationOutboxMessage = typeof notificationOutboxTable.$inferSelect;
