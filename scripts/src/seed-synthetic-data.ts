import { randomUUID } from "node:crypto";
import { faker } from "@faker-js/faker";
import { and, count, eq, gte, lt, sql } from "drizzle-orm";
import {
  clientsTable,
  db,
  deliveriesTable,
  itemsTable,
  pool,
  receiptsTable,
  type DeliveryLineItemRecord,
} from "@workspace/db";

const YEAR = 2026;
const CLIENT_COUNT = 20;
const ITEM_COUNT = 18;
const RECENT_SHIPMENTS_PER_MONTH = 25;
const HISTORY_MONTHLY_TARGET = 40;
const args = process.argv.slice(2).filter((argument) => argument !== "--");
const applyChanges = args.includes("--apply");
const periodArgument = args.find((argument) => argument.startsWith("--period="));
const periodFlagIndex = args.indexOf("--period");
const periodValue = periodArgument
  ? periodArgument.slice("--period=".length)
  : periodFlagIndex >= 0
    ? args[periodFlagIndex + 1]
    : "recent";
if (periodValue !== "recent" && periodValue !== "history") {
  throw new Error("Invalid --period. Choose recent or history.");
}
const period = periodValue;

type Period = "recent" | "history";
type MonthPlan = {
  year: number;
  monthIndex: number;
  shipmentCount: number;
  fillToTarget?: boolean;
};

const monthPlans: MonthPlan[] =
  period === "history"
    ? [
        { year: 2025, monthIndex: 10, shipmentCount: HISTORY_MONTHLY_TARGET, fillToTarget: true },
        { year: 2025, monthIndex: 11, shipmentCount: HISTORY_MONTHLY_TARGET, fillToTarget: true },
        ...[0, 1, 2, 3, 4].map((monthIndex) => ({
          year: 2026,
          monthIndex,
          shipmentCount: HISTORY_MONTHLY_TARGET,
          fillToTarget: true,
        })),
      ]
    : [5, 6, 7, 8, 9].map((monthIndex) => ({
        year: 2026,
        monthIndex,
        shipmentCount: RECENT_SHIPMENTS_PER_MONTH,
      }));

const priceProfile =
  period === "history"
    ? {
        minItemPrice: 1_200,
        maxItemPrice: 3_000,
        maxQuantity: 4,
        maxLineItems: 4,
        maxShipmentValue: 20_000,
      }
    : {
        minItemPrice: 250,
        maxItemPrice: 1_500,
        maxQuantity: 3,
        maxLineItems: 4,
        maxShipmentValue: 15_000,
      };

function readBatchId(): string {
  const equalsArgument = args.find((argument) => argument.startsWith("--batch-id="));
  const flagIndex = args.indexOf("--batch-id");
  const providedBatchId = equalsArgument
    ? equalsArgument.slice("--batch-id=".length)
    : flagIndex >= 0
      ? args[flagIndex + 1]
      : undefined;

  if (providedBatchId !== undefined) {
    if (!/^[a-zA-Z0-9_-]{1,32}$/.test(providedBatchId)) {
      throw new Error(
        "Invalid --batch-id. Use 1–32 letters, numbers, hyphens, or underscores.",
      );
    }
    return providedBatchId;
  }

  const timestamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  return `${timestamp}-${randomUUID().replace(/-/g, "").slice(0, 8)}`;
}

const batchId = readBatchId();
const seedMarker = `global-express-synthetic-${batchId}`;

function batchSeed(value: string): number {
  let seed = 2166136261;
  for (const character of value) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  }
  return seed >>> 0;
}

type DeliveryStatus = "pending" | "in_transit" | "delivered" | "cancelled";

function monthKey(year: number, monthIndex: number): string {
  return `${year}${String(monthIndex + 1).padStart(2, "0")}`;
}

function dateInRange(from: Date, to: Date): Date {
  return faker.date.between({ from, to });
}

function dateAtUtcOffset(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function dateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

function capLineItems(
  lineItems: DeliveryLineItemRecord[],
  maxTotal: number,
): DeliveryLineItemRecord[] {
  const currentTotal = lineItems.reduce((sum, item) => sum + item.total, 0);
  if (currentTotal <= maxTotal) return lineItems;

  let allocated = 0;
  return lineItems.map((item, index) => {
    const total =
      index === lineItems.length - 1
        ? cents(maxTotal - allocated)
        : cents((item.total * maxTotal) / currentTotal);
    allocated += total;
    return {
      ...item,
      unitPrice: total / item.quantity,
      total,
    };
  });
}

async function main() {
  if (process.env.NODE_ENV !== "development") {
    throw new Error(
      "Refusing to seed: set NODE_ENV=development explicitly. Production databases are not supported.",
    );
  }

  if (!applyChanges) {
    console.log(
      period === "history"
        ? `Dry run for batch "${batchId}": fill November 2025–May 2026 to ${HISTORY_MONTHLY_TARGET} shipments per month, plus receipts for delivered shipments. New shipment values are capped at EGP ${priceProfile.maxShipmentValue.toLocaleString()}.`
        : `Dry run for batch "${batchId}": ${CLIENT_COUNT} clients, ${ITEM_COUNT} items, and ${RECENT_SHIPMENTS_PER_MONTH * monthPlans.length} new shipments for June–October ${YEAR}, plus receipts for delivered shipments. New shipment values are capped at EGP ${priceProfile.maxShipmentValue.toLocaleString()}.`,
    );
    console.log(
      `To create this batch, run with --apply --period=${period} --batch-id ${batchId}. Reusing the same batch ID is duplicate-safe.`,
    );
    return;
  }

  faker.seed(batchSeed(batchId));

  const totals = await db.transaction(async (tx) => {
    // Serialize retries that use the same batch ID, including client/item rows
    // whose tables do not have unique constraints on their synthetic keys.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${batchId})::bigint)`);

    let clientsCreated = 0;
    let clientsAlreadyPresent = 0;
    let itemsCreated = 0;
    let itemsAlreadyPresent = 0;
    let deliveriesCreated = 0;
    let deliveriesAlreadyPresent = 0;
    let receiptsCreated = 0;
    let receiptsAlreadyPresent = 0;

    const preparedMonths = [];
    for (const plan of monthPlans) {
      const monthStart = new Date(Date.UTC(plan.year, plan.monthIndex, 1));
      const nextMonthStart = new Date(Date.UTC(plan.year, plan.monthIndex + 1, 1));
      let currentCount = 0;
      if (plan.fillToTarget) {
        const [existingCount] = await tx
          .select({ value: count() })
          .from(deliveriesTable)
          .where(
            and(
              gte(deliveriesTable.createdAt, monthStart),
              lt(deliveriesTable.createdAt, nextMonthStart),
            ),
          );
        currentCount = Number(existingCount.value);
      }
      const toCreate = plan.fillToTarget
        ? Math.max(0, plan.shipmentCount - currentCount)
        : plan.shipmentCount;
      preparedMonths.push({
        ...plan,
        monthStart,
        monthEnd: new Date(nextMonthStart.getTime() - 1000),
        firstSequence: plan.fillToTarget ? currentCount + 1 : 1,
        toCreate,
      });
    }

    if (preparedMonths.every((month) => month.toCreate === 0)) {
      const batchNote = `[${seedMarker}]`;
      const [existingClients] = await tx
        .select({ value: count() })
        .from(clientsTable)
        .where(sql`strpos(${clientsTable.notes}, ${batchNote}) > 0`);
      const [existingItems] = await tx
        .select({ value: count() })
        .from(itemsTable)
        .where(sql`strpos(${itemsTable.description}, ${seedMarker}) > 0`);
      const [existingDeliveries] = await tx
        .select({ value: count() })
        .from(deliveriesTable)
        .where(sql`strpos(${deliveriesTable.notes}, ${batchNote}) > 0`);
      const [existingReceipts] = await tx
        .select({ value: count() })
        .from(receiptsTable)
        .where(sql`strpos(${receiptsTable.notes}, ${batchNote}) > 0`);
      return {
        clientsCreated,
        clientsAlreadyPresent: Number(existingClients.value),
        itemsCreated,
        itemsAlreadyPresent: Number(existingItems.value),
        deliveriesCreated,
        deliveriesAlreadyPresent: Number(existingDeliveries.value),
        receiptsCreated,
        receiptsAlreadyPresent: Number(existingReceipts.value),
      };
    }

    const clients = [];
    for (let index = 1; index <= CLIENT_COUNT; index += 1) {
      const email = `client.${batchId}.${String(index).padStart(3, "0")}@synthetic.example.test`;
      const [existing] = await tx
        .select()
        .from(clientsTable)
        .where(eq(clientsTable.email, email));

      if (existing) {
        clients.push(existing);
        clientsAlreadyPresent += 1;
        continue;
      }

      const [client] = await tx
        .insert(clientsTable)
        .values({
          name: faker.person.fullName(),
          email,
          phone: `+20 100 555 ${String(index).padStart(4, "0")}`,
          address: faker.location.streetAddress({ useFullAddress: true }),
          company: `${faker.company.name()} (Demo)`,
          notes: `[${seedMarker}] Synthetic demo client.`,
        })
        .returning();
      clients.push(client);
      clientsCreated += 1;
    }

    const categories = ["Packaging", "Electronics", "Machinery", "Textiles", "Food"];
    const units = ["box", "pallet", "piece", "carton", "crate"];
    const items = [];
    for (let index = 1; index <= ITEM_COUNT; index += 1) {
      const code = `SYN-${batchId}-ITEM-${String(index).padStart(3, "0")}`.toUpperCase();
      const [existing] = await tx
        .select()
        .from(itemsTable)
        .where(eq(itemsTable.code, code));

      if (existing) {
        items.push(existing);
        itemsAlreadyPresent += 1;
        continue;
      }

      const name = faker.commerce.productName();
      const [item] = await tx
        .insert(itemsTable)
        .values({
          code,
          name,
          description: `${name} — synthetic demo item (${seedMarker})`,
          category: faker.helpers.arrayElement(categories),
          unitPrice: String(
            faker.number.int({
              min: priceProfile.minItemPrice,
              max: priceProfile.maxItemPrice,
            }),
          ),
          unit: faker.helpers.arrayElement(units),
          weight: String(faker.number.float({ min: 0.5, max: 900, fractionDigits: 3 })),
          dimensions: `${faker.number.int({ min: 10, max: 180 })} × ${faker.number.int({ min: 10, max: 160 })} × ${faker.number.int({ min: 10, max: 140 })} cm`,
        })
        .returning();
      items.push(item);
      itemsCreated += 1;
    }

    const statusPattern: DeliveryStatus[] =
      period === "history"
        ? ["delivered", "delivered", "delivered", "cancelled"]
        : [
            "delivered",
            "delivered",
            "delivered",
            "delivered",
            "delivered",
            "delivered",
            "delivered",
            "delivered",
            "delivered",
            "cancelled",
          ];

    for (const month of preparedMonths) {
      const key = monthKey(month.year, month.monthIndex);

      for (
        let offset = 0;
        offset < month.toCreate;
        offset += 1
      ) {
        const index = month.firstSequence + offset;
        const sequence = String(index).padStart(3, "0");
        const trackingNumber = `SYN-FRT-${batchId}-${key}-${sequence}`;
        let [delivery] = await tx
          .select()
          .from(deliveriesTable)
          .where(eq(deliveriesTable.trackingNumber, trackingNumber));

        if (!delivery) {
          const client = faker.helpers.arrayElement(clients);
          const createdAt = dateInRange(month.monthStart, month.monthEnd);
          const status = statusPattern[(index - 1) % statusPattern.length];
          const scheduledDate = dateOnly(
            dateAtUtcOffset(
              createdAt,
              faker.number.int({ min: -4, max: 18 }),
            ),
          );

          const lineItems: DeliveryLineItemRecord[] = faker.helpers
            .arrayElements(items, { min: 1, max: priceProfile.maxLineItems })
            .map((item) => {
              const quantity = faker.number.int({ min: 1, max: priceProfile.maxQuantity });
              const unitPrice = Number(item.unitPrice);
              return {
                itemId: item.id,
                itemName: item.name,
                quantity,
                unitPrice,
                total: cents(quantity * unitPrice),
              };
            });
          const pricedLineItems = capLineItems(lineItems, priceProfile.maxShipmentValue);
          const totalAmount = cents(
            pricedLineItems.reduce((sum, line) => sum + line.total, 0),
          );
          if (totalAmount > priceProfile.maxShipmentValue) {
            throw new Error(
              `Generated shipment exceeds the ${priceProfile.maxShipmentValue} EGP safety cap.`,
            );
          }
          const deliveredAt =
            status === "delivered"
              ? dateInRange(createdAt, month.monthEnd)
              : null;

          [delivery] = await tx
            .insert(deliveriesTable)
            .values({
              trackingNumber,
              clientId: client.id,
              clientName: client.name,
              originAddress: faker.location.streetAddress({ useFullAddress: true }),
              destinationAddress: faker.location.streetAddress({ useFullAddress: true }),
              status,
              totalAmount: String(totalAmount),
              notes: `[${seedMarker}] Synthetic demo shipment.`,
              scheduledDate,
              deliveredAt,
              lineItems: pricedLineItems,
              createdAt,
              updatedAt: createdAt,
            })
            .returning();
          deliveriesCreated += 1;
        } else {
          deliveriesAlreadyPresent += 1;
        }

        if (delivery.status !== "delivered") continue;

        const receiptNumber = `SYN-RCP-${batchId}-${key}-${sequence}`;
        const [existingReceipt] = await tx
          .select({ id: receiptsTable.id })
          .from(receiptsTable)
          .where(eq(receiptsTable.receiptNumber, receiptNumber));
        if (existingReceipt) {
          receiptsAlreadyPresent += 1;
          continue;
        }

        const [client] = await tx
          .select()
          .from(clientsTable)
          .where(eq(clientsTable.id, delivery.clientId));
        if (!client) throw new Error(`Missing client for seeded shipment ${trackingNumber}`);

        const lineItems = (delivery.lineItems as DeliveryLineItemRecord[]) ?? [];
        const subtotal = Number(delivery.totalAmount);
        const tax = cents(subtotal * 0.14);
        await tx.insert(receiptsTable).values({
          receiptNumber,
          deliveryId: delivery.id,
          trackingNumber: delivery.trackingNumber,
          clientId: client.id,
          clientName: client.name,
          clientEmail: client.email,
          clientPhone: client.phone,
          clientAddress: client.address,
          lineItems,
          subtotal: String(subtotal),
          tax: String(tax),
          totalAmount: String(cents(subtotal + tax)),
          notes: `[${seedMarker}] Synthetic demo receipt.`,
          issuedAt: delivery.deliveredAt ?? delivery.createdAt,
        });
        receiptsCreated += 1;
      }
    }

    return {
      clientsCreated,
      clientsAlreadyPresent,
      itemsCreated,
      itemsAlreadyPresent,
      deliveriesCreated,
      deliveriesAlreadyPresent,
      receiptsCreated,
      receiptsAlreadyPresent,
    };
  });

  const createdCount =
    totals.clientsCreated +
    totals.itemsCreated +
    totals.deliveriesCreated +
    totals.receiptsCreated;
  const alreadyPresentCount =
    totals.clientsAlreadyPresent +
    totals.itemsAlreadyPresent +
    totals.deliveriesAlreadyPresent +
    totals.receiptsAlreadyPresent;
  console.log(
    `Synthetic ${period} batch "${batchId}": ${createdCount} new records added; ${alreadyPresentCount} from this batch already present. Other records were not modified or deleted.`,
  );
  if (period === "history" && totals.deliveriesCreated === 0) {
    console.log(
      `The November 2025–May 2026 months already meet the ${HISTORY_MONTHLY_TARGET}-shipment target; no new shipments were needed.`,
    );
  }
  console.table([
    {
      entity: "Clients",
      created: totals.clientsCreated,
      alreadyPresent: totals.clientsAlreadyPresent,
      total: totals.clientsCreated + totals.clientsAlreadyPresent,
    },
    {
      entity: "Catalog items",
      created: totals.itemsCreated,
      alreadyPresent: totals.itemsAlreadyPresent,
      total: totals.itemsCreated + totals.itemsAlreadyPresent,
    },
    {
      entity: "Shipments",
      created: totals.deliveriesCreated,
      alreadyPresent: totals.deliveriesAlreadyPresent,
      total: totals.deliveriesCreated + totals.deliveriesAlreadyPresent,
    },
    {
      entity: "Receipts",
      created: totals.receiptsCreated,
      alreadyPresent: totals.receiptsAlreadyPresent,
      total: totals.receiptsCreated + totals.receiptsAlreadyPresent,
    },
  ]);
}

main()
  .catch((error: unknown) => {
    console.error("Synthetic data seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
