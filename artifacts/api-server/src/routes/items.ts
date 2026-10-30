import { Router, type IRouter } from "express";
import { eq, ilike, and, or } from "drizzle-orm";
import { db, itemsTable } from "@workspace/db";
import {
  ListItemsQueryParams,
  CreateItemBody,
  GetItemParams,
  UpdateItemParams,
  UpdateItemBody,
  DeleteItemParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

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

  const [item] = await db
    .insert(itemsTable)
    .values({
      ...parsed.data,
      unitPrice: String(parsed.data.unitPrice),
      weight: parsed.data.weight == null ? undefined : String(parsed.data.weight),
    })
    .returning();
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

  const updateData: Record<string, unknown> = { ...parsed.data, updatedAt: new Date() };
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
    res.status(404).json({ error: "Item not found" });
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

  const [item] = await db.delete(itemsTable).where(eq(itemsTable.id, params.data.id)).returning();
  if (!item) {
    res.status(404).json({ error: "Item not found" });
    return;
  }

  res.sendStatus(204);
});

export function formatItem(i: typeof itemsTable.$inferSelect) {
  return {
    id: i.id,
    name: i.name,
    description: i.description ?? null,
    category: i.category,
    unitPrice: parseFloat(i.unitPrice ?? "0"),
    unit: i.unit,
    weight: i.weight != null ? parseFloat(i.weight) : null,
    dimensions: i.dimensions ?? null,
    createdAt: i.createdAt.toISOString(),
  };
}

export default router;
