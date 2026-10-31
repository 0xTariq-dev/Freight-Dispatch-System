import { randomUUID } from "node:crypto";
import { faker } from "@faker-js/faker";
import { eq, sql } from "drizzle-orm";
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
const MONTHS = [5, 6, 7, 8, 9] as const;
const CLIENT_COUNT = 20;
const ITEM_COUNT = 18;
const DELIVERIES_PER_MONTH = 25;
const MAX_ITEM_UNIT_PRICE_EGP = 3_000;
const MAX_SHIPMENT_VALUE_EGP = 50_000;
const MAX_QUANTITY_PER_LINE_ITEM = 4;
const MAX_LINE_ITEMS_PER_SHIPMENT = 4;
const args = process.argv.slice(2).filter((argument) => argument !== "--");
const applyChanges = args.includes("--apply");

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

function monthKey(month: number): string {
  return `${YEAR}${String(month + 1).padStart(2, "0")}`;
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

async function main() {
  if (process.env.NODE_ENV !== "development") {
    throw new Error(
      "Refusing to seed: set NODE_ENV=development explicitly. Production databases are not supported.",
    );
  }

  if (!applyChanges) {
    console.log(
      `Dry run for batch "${batchId}": ${CLIENT_COUNT} clients, ${ITEM_COUNT} items, and ${DELIVERIES_PER_MONTH * MONTHS.length} shipments for June–October ${YEAR}, plus receipts for delivered shipments.`,
    );
    console.log(
      `To create this batch, run with --apply --batch-id ${batchId}. Reusing the same batch ID is duplicate-safe.`,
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
      const code = `SYN-${batchId}-ITEM-${String(index).padStart(3, "0")}`;
      const [existing] = await tx
        .select()
        .from(itemsTable)
        .where(eq(itemsTable.name, code));

      if (existing) {
        items.push(existing);
        itemsAlreadyPresent += 1;
        continue;
      }

      const [item] = await tx
        .insert(itemsTable)
        .values({
          name: code,
          description: `${faker.commerce.productName()} — synthetic demo item (${seedMarker})`,
          category: faker.helpers.arrayElement(categories),
          unitPrice: String(faker.number.int({ min: 250, max: MAX_ITEM_UNIT_PRICE_EGP })),
          unit: faker.helpers.arrayElement(units),
          weight: String(faker.number.float({ min: 0.5, max: 900, fractionDigits: 3 })),
          dimensions: `${faker.number.int({ min: 10, max: 180 })} × ${faker.number.int({ min: 10, max: 160 })} × ${faker.number.int({ min: 10, max: 140 })} cm`,
        })
        .returning();
      items.push(item);
      itemsCreated += 1;
    }

    const statusPattern: DeliveryStatus[] = [
      "delivered",
      "delivered",
      "in_transit",
      "pending",
      "delivered",
      "cancelled",
      "in_transit",
      "delivered",
      "pending",
      "delivered",
    ];

    for (const month of MONTHS) {
      const monthStart = new Date(Date.UTC(YEAR, month, 1, 0, 0, 0));
      const monthEnd = new Date(Date.UTC(YEAR, month + 1, 0, 23, 59, 59));
      const key = monthKey(month);

      for (let index = 1; index <= DELIVERIES_PER_MONTH; index += 1) {
        const sequence = String(index).padStart(3, "0");
        const trackingNumber = `SYN-FRT-${batchId}-${key}-${sequence}`;
        let [delivery] = await tx
          .select()
          .from(deliveriesTable)
          .where(eq(deliveriesTable.trackingNumber, trackingNumber));

        if (!delivery) {
          const client = faker.helpers.arrayElement(clients);
          const createdAt = dateInRange(monthStart, monthEnd);
          const status = statusPattern[(index - 1) % statusPattern.length];
          const scheduledDate = dateOnly(dateAtUtcOffset(
            createdAt,
            faker.number.int({ min: -4, max: 18 }),
          ));

          const lineItems: DeliveryLineItemRecord[] = faker.helpers
            .arrayElements(items, { min: 1, max: MAX_LINE_ITEMS_PER_SHIPMENT })
            .map((item) => {
              const quantity = faker.number.int({ min: 1, max: MAX_QUANTITY_PER_LINE_ITEM });
              const unitPrice = Number(item.unitPrice);
              return {
                itemId: item.id,
                itemName: item.name,
                quantity,
                unitPrice,
                total: cents(quantity * unitPrice),
              };
            });
          const totalAmount = cents(lineItems.reduce((sum, line) => sum + line.total, 0));
          if (totalAmount > MAX_SHIPMENT_VALUE_EGP) {
            throw new Error(
              `Generated shipment exceeds the ${MAX_SHIPMENT_VALUE_EGP} EGP safety cap.`,
            );
          }
          const deliveredAt =
            status === "delivered"
              ? dateInRange(createdAt, monthEnd)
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
              lineItems,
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
    `Synthetic batch "${batchId}" for June–October ${YEAR}: ${createdCount} new records added; ${alreadyPresentCount} from this batch already present. Other records were not modified or deleted.`,
  );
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
