import { pgTable, serial, text, boolean, jsonb, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export type ModulePermissionMap = Record<string, string[]>;

export const accessRolesTable = pgTable("access_roles", {
  id: serial("id").primaryKey(),
  roleKey: text("role_key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  isSystem: boolean("is_system").notNull().default(false),
  permissions: jsonb("permissions").$type<ModulePermissionMap>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("access_roles_key_unique").on(table.roleKey)]);

export const insertAccessRoleSchema = createInsertSchema(accessRolesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertAccessRole = z.infer<typeof insertAccessRoleSchema>;
export type AccessRole = typeof accessRolesTable.$inferSelect;
