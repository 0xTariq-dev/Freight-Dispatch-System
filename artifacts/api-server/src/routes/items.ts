import { Router, type IRouter } from "express";
import { eq, ilike, and, or, sql } from "drizzle-orm";
import { db, itemCategoriesTable, itemsTable } from "@workspace/db";
import {
  ListItemsQueryParams,
  CreateItemBody,
  ListItemCategoriesResponse,
  CreateItemCategoryBody,
  CreateItemCategoryResponse,
  GetItemParams,
  UpdateItemParams,
  UpdateItemBody,
  DeleteItemParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/item-categories", async (req, res): Promise<void> => {
  const [savedCategories, legacyCategories] = await Promise.all([
    db.select({ name: itemCategoriesTable.name }).from(itemCategoriesTable),
    db.selectDistinct({ name: itemsTable.category }).from(itemsTable),
  ]);

  const categories = new Map<string, string>();
  const savedKeys = new Set(savedCategories.map(({ name }) => name.trim().toLocaleLowerCase()));
  const legacyByKey = new Map<string, string>();
  for (const { name } of legacyCategories) {
    const cleanedName = name.trim();
    if (cleanedName) legacyByKey.set(cleanedName.toLocaleLowerCase(), legacyByKey.get(cleanedName.toLocaleLowerCase()) ?? cleanedName);
  }

  const categoriesToPersist = [...legacyByKey.entries()]
    .filter(([key]) => !savedKeys.has(key))
    .map(([, name]) => ({ name }));
  if (categoriesToPersist.length) {
    await db.insert(itemCategoriesTable).values(categoriesToPersist).onConflictDoNothing();
    req.log.info({ count: categoriesToPersist.length }, "Persisted legacy inventory categories");
  }

  for (const { name } of savedCategories) {
    const cleanedName = name.trim();
    if (cleanedName) {
      const key = cleanedName.toLocaleLowerCase();
      categories.set(key, categories.get(key) ?? cleanedName);
    }
  }
  for (const name of legacyByKey.values()) {
    const cleanedName = name.trim();
    if (cleanedName) {
      const key = cleanedName.toLocaleLowerCase();
      categories.set(key, categories.get(key) ?? cleanedName);
    }
  }

  res.json(
    ListItemCategoriesResponse.parse(
      [...categories.values()].sort((a, b) => a.localeCompare(b)).map((name) => ({ name })),
    ),
  );
});

router.post("/item-categories", async (req, res): Promise<void> => {
  const parsed = CreateItemCategoryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid item category" });
    return;
  }

  const name = parsed.data.name.trim();
  if (!name || name.length > 80) {
    res.status(400).json({ error: "Invalid item category" });
    return;
  }

  const normalizedName = name.toLocaleLowerCase();
  const [savedCategory, legacyCategory] = await Promise.all([
    db.select({ name: itemCategoriesTable.name }).from(itemCategoriesTable)
      .where(sql`lower(${itemCategoriesTable.name}) = ${normalizedName}`).limit(1),
    db.select({ name: itemsTable.category }).from(itemsTable)
      .where(sql`lower(${itemsTable.category}) = ${normalizedName}`).limit(1),
  ]);
  if (savedCategory[0] || legacyCategory[0]) {
    res.status(409).json({ error: "An item category with this name already exists" });
    return;
  }

  const [category] = await db.insert(itemCategoriesTable)
    .values({ name })
    .onConflictDoNothing()
    .returning({ name: itemCategoriesTable.name });
  if (!category) {
    res.status(409).json({ error: "An item category with this name already exists" });
    return;
  }

  res.status(201).json(CreateItemCategoryResponse.parse(category));
});

router.get("/items", async (req, res): Promise<void> => {
  const query = ListItemsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const conditions = [];
  if (query.data.search) {
    const s = `%${query.data.search}%`;
    conditions.push(or(ilike(itemsTable.name, s), ilike(itemsTable.description, s)));
  }
  if (query.data.category) {
    conditions.push(eq(itemsTable.category, query.data.category));
  }

  const results =
    conditions.length > 0
      ? await db
          .select()
          .from(itemsTable)
          .where(and(...conditions))
          .orderBy(itemsTable.createdAt)
      : await db.select().from(itemsTable).orderBy(itemsTable.createdAt);

  res.json(results.map(formatItem));
});

router.post("/items", async (req, res): Promise<void> => {
  const parsed = CreateItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const category = await resolveItemCategory(parsed.data.category);
  if (!category) {
    res.status(400).json({ error: "Select an existing item category" });
    return;
  }

  const code = normalizeItemCode(parsed.data.code);
  const [item] = await db
    .insert(itemsTable)
    .values({
      ...parsed.data,
      code,
      category,
      unitPrice: String(parsed.data.unitPrice),
      weight: parsed.data.weight == null ? undefined : String(parsed.data.weight),
    })
    .onConflictDoNothing({ target: itemsTable.code })
    .returning();
  if (!item) {
    res.status(409).json({ error: "An item with this code already exists" });
    return;
  }
  res.status(201).json(formatItem(item));
});

router.get("/items/:id", async (req, res): Promise<void> => {
  const params = GetItemParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [item] = await db.select().from(itemsTable).where(eq(itemsTable.id, params.data.id));
  if (!item) {
    res.status(404).json({ error: "Item not found" });
    return;
  }

  res.json(formatItem(item));
});

router.patch("/items/:id", async (req, res): Promise<void> => {
  const params = UpdateItemParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateItemBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [existingItem] = await db
    .select({ category: itemsTable.category })
    .from(itemsTable)
    .where(eq(itemsTable.id, params.data.id));
  if (!existingItem) {
    res.status(404).json({ error: "Item not found" });
    return;
  }

  const updateData: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
  if (parsed.data.code !== undefined) {
    const code = normalizeItemCode(parsed.data.code);
    if (code) {
      const [duplicate] = await db.select({ id: itemsTable.id }).from(itemsTable)
        .where(eq(itemsTable.code, code)).limit(1);
      if (duplicate && duplicate.id !== params.data.id) {
        res.status(409).json({ error: "An item with this code already exists" });
        return;
      }
    }
    updateData.code = code;
  }
  if (parsed.data.category !== undefined) {
    const category = await resolveItemCategory(parsed.data.category);
    if (!category) {
      res.status(400).json({ error: "Select an existing item category" });
      return;
    }
    updateData.category = category;
    if (existingItem.category !== category) await persistItemCategory(existingItem.category);
  }
  if (parsed.data.unitPrice !== undefined) {
    updateData.unitPrice = String(parsed.data.unitPrice);
  }
  if (parsed.data.weight !== undefined) {
    updateData.weight = String(parsed.data.weight);
  }

  const [item] = await db
    .update(itemsTable)
    .set(updateData)
    .where(eq(itemsTable.id, params.data.id))
    .returning();

  if (!item) {
    res.status(409).json({ error: "An item with this code already exists" });
    return;
  }

  res.json(formatItem(item));
});

router.delete("/items/:id", async (req, res): Promise<void> => {
  const params = DeleteItemParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existingItem] = await db
    .select({ category: itemsTable.category })
    .from(itemsTable)
    .where(eq(itemsTable.id, params.data.id));
  if (!existingItem) {
    res.status(404).json({ error: "Item not found" });
    return;
  }
  await persistItemCategory(existingItem.category);

  const [item] = await db.delete(itemsTable).where(eq(itemsTable.id, params.data.id)).returning();
  if (!item) {
    res.status(404).json({ error: "Item not found" });
    return;
  }

  res.sendStatus(204);
});

async function resolveItemCategory(rawName: string): Promise<string | null> {
  const name = rawName.trim();
  if (!name || name.length > 80) return null;
  const normalizedName = name.toLocaleLowerCase();

  const [savedCategory] = await db
    .select({ name: itemCategoriesTable.name })
    .from(itemCategoriesTable)
    .where(sql`lower(${itemCategoriesTable.name}) = ${normalizedName}`)
    .limit(1);
  if (savedCategory) return savedCategory.name;

  const [legacyCategory] = await db
    .select({ name: itemsTable.category })
    .from(itemsTable)
    .where(sql`lower(${itemsTable.category}) = ${normalizedName}`)
    .limit(1);
  if (!legacyCategory) return null;

  await persistItemCategory(legacyCategory.name);
  return legacyCategory.name;
}

async function persistItemCategory(name: string): Promise<void> {
  const cleanedName = name.trim();
  if (cleanedName) {
    await db.insert(itemCategoriesTable).values({ name: cleanedName }).onConflictDoNothing();
  }
}

export function formatItem(i: typeof itemsTable.$inferSelect) {
  return {
    id: i.id,
    name: i.name,
    code: i.code ?? null,
    description: i.description ?? null,
    category: i.category,
    unitPrice: parseFloat(i.unitPrice ?? "0"),
    unit: i.unit,
    weight: i.weight != null ? parseFloat(i.weight) : null,
    dimensions: i.dimensions ?? null,
    createdAt: i.createdAt.toISOString(),
  };
}

function normalizeItemCode(code: string | null | undefined): string | null {
  const normalized = code?.trim().toUpperCase() ?? "";
  return normalized || null;
}

export default router;
