import { eq } from "drizzle-orm";
import {
  accessRolesTable,
  db,
  usersTable,
  type ModulePermissionMap,
} from "@workspace/db";

export const ACCESS_MODULES = [
  "dashboard",
  "deliveries",
  "clients",
  "inventory",
  "receipts",
  "reports",
  "reconciliation",
  "audit",
  "roles",
] as const;

export const ACCESS_ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "issue",
  "mark_paid",
  "refund",
  "approve",
  "import",
  "reconcile",
  "manage",
] as const;

export type AccessModule = (typeof ACCESS_MODULES)[number];
export type AccessAction = (typeof ACCESS_ACTIONS)[number];

export function normalizePermissionMap(input: unknown): ModulePermissionMap {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const result: ModulePermissionMap = {};
  for (const module of ACCESS_MODULES) {
    const value = (input as Record<string, unknown>)[module];
    if (!Array.isArray(value)) continue;
    const actions = value.filter(
      (action): action is AccessAction =>
        typeof action === "string" &&
        ACCESS_ACTIONS.includes(action as AccessAction),
    );
    if (actions.length) result[module] = [...new Set(actions)];
  }
  return result;
}

export async function getEffectivePermissions(
  userId: string,
  roleKey: string,
): Promise<ModulePermissionMap> {
  if (roleKey === "admin") {
    return Object.fromEntries(
      ACCESS_MODULES.map((module) => [module, [...ACCESS_ACTIONS]]),
    );
  }

  const [user] = await db
    .select({ modulePermissions: usersTable.modulePermissions })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  if (user?.modulePermissions !== null && user?.modulePermissions !== undefined) {
    return normalizePermissionMap(user.modulePermissions);
  }

  const [role] = await db
    .select({ permissions: accessRolesTable.permissions })
    .from(accessRolesTable)
    .where(eq(accessRolesTable.roleKey, roleKey))
    .limit(1);
  return normalizePermissionMap(role?.permissions);
}

export async function userHasPermission(
  userId: string,
  roleKey: string,
  module: AccessModule,
  action: AccessAction,
): Promise<boolean> {
  const permissions = await getEffectivePermissions(userId, roleKey);
  const actions = permissions[module] ?? [];
  return actions.includes(action) || actions.includes("manage");
}
