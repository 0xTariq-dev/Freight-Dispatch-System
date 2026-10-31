import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, ne } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import {
  accessRolesTable,
  auditEventsTable,
  db,
  usersTable,
  type ModulePermissionMap,
} from "@workspace/db";
import { ACCESS_ACTIONS, ACCESS_MODULES, normalizePermissionMap } from "../lib/access-control";

const router: IRouter = Router();
const permissionMapSchema = z.record(
  z.string(),
  z.array(z.enum(ACCESS_ACTIONS)),
).superRefine((map, ctx) => {
  for (const key of Object.keys(map)) {
    if (!ACCESS_MODULES.includes(key as (typeof ACCESS_MODULES)[number])) {
      ctx.addIssue({ code: "custom", message: `Unknown module: ${key}` });
    }
  }
});
const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).default(""),
  permissions: permissionMapSchema,
});
const updateRoleSchema = createRoleSchema.partial();
const createUserSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  email: z.email().max(254),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().max(80).default(""),
  password: z.string().min(12).max(128),
  role: z.string().min(2).max(120),
  modulePermissions: permissionMapSchema.nullable().optional(),
});
const updateUserSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().max(80).optional(),
  role: z.string().min(2).max(120).optional(),
  modulePermissions: permissionMapSchema.nullable().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(12).max(128).optional(),
});

router.get("/admin/access-control", async (_req, res): Promise<void> => {
  const [roles, users] = await Promise.all([
    db.select().from(accessRolesTable).orderBy(accessRolesTable.name),
    db.select({
      id: usersTable.id,
      username: usersTable.username,
      email: usersTable.email,
      firstName: usersTable.firstName,
      lastName: usersTable.lastName,
      role: usersTable.role,
      modulePermissions: usersTable.modulePermissions,
      isActive: usersTable.isActive,
      createdAt: usersTable.createdAt,
    }).from(usersTable).orderBy(usersTable.createdAt),
  ]);
  res.json({ roles, users });
});

router.post("/admin/roles", async (req, res): Promise<void> => {
  const parsed = createRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid role data" });
    return;
  }
  const roleKey = `custom-${randomUUID()}`;
  const [role] = await db.insert(accessRolesTable).values({
    roleKey,
    name: parsed.data.name,
    description: parsed.data.description,
    permissions: normalizePermissionMap(parsed.data.permissions),
    isSystem: false,
  }).returning();
  if (!role) {
    res.status(500).json({ error: "Unable to create role" });
    return;
  }
  await db.insert(auditEventsTable).values({
    actorUserId: req.user?.id ?? null,
    action: "access.role_created",
    entityType: "access_role",
    entityId: role.id,
    entityLabel: role.name,
    details: { moduleCount: Object.keys(role.permissions).length },
  });
  res.status(201).json(role);
});

router.patch("/admin/roles/:roleKey", async (req, res): Promise<void> => {
  const roleKey = Array.isArray(req.params.roleKey) ? req.params.roleKey[0] : req.params.roleKey;
  const parsed = updateRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid role update" });
    return;
  }
  const [existing] = await db.select().from(accessRolesTable)
    .where(eq(accessRolesTable.roleKey, roleKey)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "Role not found" });
    return;
  }
  if (existing.isSystem) {
    res.status(403).json({ error: "Built-in role templates cannot be changed" });
    return;
  }
  const update: Partial<typeof accessRolesTable.$inferInsert> = { updatedAt: new Date() };
  if (parsed.data.name !== undefined) update.name = parsed.data.name;
  if (parsed.data.description !== undefined) update.description = parsed.data.description;
  if (parsed.data.permissions !== undefined) update.permissions = normalizePermissionMap(parsed.data.permissions);
  const [role] = await db.update(accessRolesTable).set(update)
    .where(eq(accessRolesTable.roleKey, roleKey)).returning();
  if (!role) {
    res.status(404).json({ error: "Role not found" });
    return;
  }
  await db.insert(auditEventsTable).values({
    actorUserId: req.user?.id ?? null,
    action: "access.role_updated",
    entityType: "access_role",
    entityId: role.id,
    entityLabel: role.name,
    details: { changedFields: Object.keys(parsed.data) },
  });
  res.json(role);
});

router.delete("/admin/roles/:roleKey", async (req, res): Promise<void> => {
  const roleKey = Array.isArray(req.params.roleKey) ? req.params.roleKey[0] : req.params.roleKey;
  const [role] = await db.select().from(accessRolesTable)
    .where(eq(accessRolesTable.roleKey, roleKey)).limit(1);
  if (!role) {
    res.status(404).json({ error: "Role not found" });
    return;
  }
  if (role.isSystem) {
    res.status(403).json({ error: "Built-in roles cannot be deleted" });
    return;
  }
  const [assigned] = await db.select({ id: usersTable.id }).from(usersTable)
    .where(eq(usersTable.role, roleKey)).limit(1);
  if (assigned) {
    res.status(409).json({ error: "Reassign users before deleting this role" });
    return;
  }
  await db.delete(accessRolesTable).where(eq(accessRolesTable.roleKey, roleKey));
  await db.insert(auditEventsTable).values({
    actorUserId: req.user?.id ?? null,
    action: "access.role_deleted",
    entityType: "access_role",
    entityId: role.id,
    entityLabel: role.name,
  });
  res.json({ success: true });
});

router.post("/admin/users", async (req, res): Promise<void> => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid user data" });
    return;
  }
  const [role] = await db.select({ roleKey: accessRolesTable.roleKey })
    .from(accessRolesTable).where(eq(accessRolesTable.roleKey, parsed.data.role)).limit(1);
  if (!role) {
    res.status(400).json({ error: "Select a valid role" });
    return;
  }
  try {
    const [user] = await db.insert(usersTable).values({
      username: parsed.data.username,
      email: parsed.data.email.trim().toLowerCase(),
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      passwordHash: await bcrypt.hash(parsed.data.password, 12),
      role: parsed.data.role,
      modulePermissions: parsed.data.modulePermissions ?? null,
    }).returning({
      id: usersTable.id,
      username: usersTable.username,
      email: usersTable.email,
      firstName: usersTable.firstName,
      lastName: usersTable.lastName,
      role: usersTable.role,
      modulePermissions: usersTable.modulePermissions,
      isActive: usersTable.isActive,
    });
    if (!user) {
      res.status(500).json({ error: "Unable to create user" });
      return;
    }
    await db.insert(auditEventsTable).values({
      actorUserId: req.user?.id ?? null,
      action: "access.user_created",
      entityType: "user",
      entityId: 0,
    entityKey: user.id,
      entityLabel: user.username ?? user.id,
      details: { role: user.role, permissionModules: Object.keys(user.modulePermissions ?? {}) },
    });
    res.status(201).json(user);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      res.status(409).json({ error: "Username or email is already in use" });
      return;
    }
    req.log.error({ err: error }, "User provisioning failed");
    res.status(500).json({ error: "Unable to create user" });
  }
});

router.patch("/admin/users/:id", async (req, res): Promise<void> => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid user update" });
    return;
  }
  if (parsed.data.role) {
    const [role] = await db.select({ roleKey: accessRolesTable.roleKey })
      .from(accessRolesTable).where(eq(accessRolesTable.roleKey, parsed.data.role)).limit(1);
    if (!role) {
      res.status(400).json({ error: "Select a valid role" });
      return;
    }
  }
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!existing) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const nextRole = parsed.data.role ?? existing.role;
  const disablingAdmin = existing.role === "admin" && (nextRole !== "admin" || parsed.data.isActive === false);
  if (disablingAdmin) {
    const [count] = await db.select({ id: usersTable.id }).from(usersTable)
      .where(and(eq(usersTable.role, "admin"), eq(usersTable.isActive, true), ne(usersTable.id, id)))
      .limit(1);
    if (!count) {
      res.status(409).json({ error: "Keep at least one active administrator" });
      return;
    }
  }
  const values: Partial<typeof usersTable.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (parsed.data.firstName !== undefined) values.firstName = parsed.data.firstName;
  if (parsed.data.lastName !== undefined) values.lastName = parsed.data.lastName;
  if (parsed.data.role !== undefined) values.role = parsed.data.role;
  if (parsed.data.modulePermissions !== undefined) values.modulePermissions = parsed.data.modulePermissions;
  if (parsed.data.isActive !== undefined) values.isActive = parsed.data.isActive;
  if (parsed.data.password) values.passwordHash = await bcrypt.hash(parsed.data.password, 12);

  const [user] = await db.update(usersTable).set(values).where(eq(usersTable.id, id)).returning({
    id: usersTable.id,
    username: usersTable.username,
    email: usersTable.email,
    firstName: usersTable.firstName,
    lastName: usersTable.lastName,
    role: usersTable.role,
    modulePermissions: usersTable.modulePermissions,
    isActive: usersTable.isActive,
  });
  await db.insert(auditEventsTable).values({
    actorUserId: req.user?.id ?? null,
    action: "access.user_updated",
    entityType: "user",
    entityId: 0,
    entityKey: id,
    entityLabel: user?.username ?? id,
    details: {
      changedFields: Object.keys(parsed.data).filter((field) => field !== "password"),
      passwordReset: Boolean(parsed.data.password),
    },
  });
  res.json(user);
});

export default router;
