import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import {
  accessRolesTable,
  db,
  exceptionSlaRulesTable,
  usersTable,
  type ModulePermissionMap,
} from "@workspace/db";
import { logger } from "./logger";

const allModules = ["dashboard", "deliveries", "clients", "inventory", "receipts", "reports", "reconciliation", "audit", "roles"];
const allActions = ["view", "create", "edit", "delete", "issue", "mark_paid", "refund", "approve", "import", "reconcile", "manage"];
const permissions = (entries: Record<string, string[]>): ModulePermissionMap => entries;

const builtInRoles = [
  {
    roleKey: "admin",
    name: "Admin",
    description: "Full controls, audit tracking, user creation and permission assignment.",
    isSystem: true,
    permissions: permissions(Object.fromEntries(allModules.map((module) => [module, allActions]))),
  },
  {
    roleKey: "operations",
    name: "Operations",
    description: "Access and actions are assigned per operator and module.",
    isSystem: true,
    permissions: permissions({}),
  },
  {
    roleKey: "finance",
    name: "Finance",
    description: "Manage receipts, payments, refunds and reconciliation; view other enabled modules.",
    isSystem: true,
    permissions: permissions({
      dashboard: ["view"],
      deliveries: ["view"],
      clients: ["view"],
      inventory: ["view"],
      receipts: ["view", "issue", "mark_paid", "refund"],
      reports: ["view"],
      reconciliation: ["view", "import", "reconcile"],
    }),
  },
  {
    roleKey: "viewer",
    name: "Read-only",
    description: "View only the modules assigned to this account.",
    isSystem: true,
    permissions: permissions({}),
  },
];

export async function seedAccessControl() {
  try {
    for (const role of builtInRoles) {
      await db.insert(accessRolesTable).values(role).onConflictDoUpdate({
        target: accessRolesTable.roleKey,
        set: {
          name: role.name,
          description: role.description,
          isSystem: true,
          permissions: role.permissions,
          updatedAt: new Date(),
        },
      });
    }

    const defaultExceptionRules = [
      { ruleKey: "due_soon", thresholdValue: 1 },
      { ruleKey: "stalled_milestone", thresholdValue: 24 },
      { ruleKey: "return_approval", thresholdValue: 24 },
    ];
    for (const rule of defaultExceptionRules) {
      await db.insert(exceptionSlaRulesTable).values(rule).onConflictDoNothing({
        target: exceptionSlaRulesTable.ruleKey,
      });
    }

    await db.update(usersTable).set({ role: "operations", updatedAt: new Date() })
      .where(eq(usersTable.role, "user"));

    const [admin] = await db.select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.role, "admin"))
      .limit(1);

    const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    const bootstrapUsername = process.env.BOOTSTRAP_ADMIN_USERNAME;
    const bootstrapEmail = process.env.BOOTSTRAP_ADMIN_EMAIL;
    if (!admin && bootstrapPassword && bootstrapUsername) {
      const [existing] = await db.select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.username, bootstrapUsername));
      if (!existing) {
        await db.insert(usersTable).values({
          username: bootstrapUsername,
          email: bootstrapEmail?.toLowerCase() ?? null,
          passwordHash: await bcrypt.hash(bootstrapPassword, 12),
          firstName: "Administrator",
          role: "admin",
        });
        logger.info("Bootstrap administrator created from configured secret");
      }
    }
  } catch (err) {
    logger.error({ err }, "Failed to initialize access-control roles");
  }
}
