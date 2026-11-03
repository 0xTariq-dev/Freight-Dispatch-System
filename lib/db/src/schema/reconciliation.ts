import { customType, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { receiptsTable } from "./receipts";
import { usersTable } from "./users";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const reconciliationImportsTable = pgTable("reconciliation_imports", {
  id: serial("id").primaryKey(),
  source: text("source").notNull().default("bank_csv"),
  originalFileName: text("original_file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  sha256: text("sha256").notNull().unique(),
  fileBytes: bytea("file_bytes"),
  fileObjectKey: text("file_object_key"),
  rowCount: integer("row_count").notNull().default(0),
  uploadedBy: text("uploaded_by").references(() => usersTable.id, { onDelete: "set null" }),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [index("reconciliation_imports_expiry_idx").on(table.expiresAt)]);

export const reconciliationTransactionsTable = pgTable("reconciliation_transactions", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(),
  externalId: text("external_id"),
  reference: text("reference"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  amount: text("amount").notNull(),
  currency: text("currency").notNull().default("EGP"),
  direction: text("direction").notNull().default("payment"),
  description: text("description"),
  importId: integer("import_id").references(() => reconciliationImportsTable.id, { onDelete: "cascade" }),
  suggestedReceiptId: integer("suggested_receipt_id").references(() => receiptsTable.id, { onDelete: "set null" }),
  matchedReceiptId: integer("matched_receipt_id").references(() => receiptsTable.id, { onDelete: "set null" }),
  matchStatus: text("match_status").notNull().default("unmatched"),
  matchedBy: text("matched_by").references(() => usersTable.id, { onDelete: "set null" }),
  matchedAt: timestamp("matched_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("reconciliation_transactions_source_external_unique").on(table.source, table.externalId),
  index("reconciliation_transactions_status_idx").on(table.matchStatus, table.occurredAt),
]);

export const insertReconciliationImportSchema = createInsertSchema(reconciliationImportsTable).omit({
  id: true,
  importedAt: true,
});
export const insertReconciliationTransactionSchema = createInsertSchema(reconciliationTransactionsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertReconciliationImport = z.infer<typeof insertReconciliationImportSchema>;
export type InsertReconciliationTransaction = z.infer<typeof insertReconciliationTransactionSchema>;
