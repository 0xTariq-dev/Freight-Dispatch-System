import { faker } from "@faker-js/faker";
import { eq } from "drizzle-orm";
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
const SEED_MARKER = "global-express-synthetic-2026";
const applyChanges = process.argv.includes("--apply");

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
      "Dry run only. Add --apply to insert synthetic records. No existing records are deleted or overwritten.",
    );
    return;
  }

  faker.seed(20261031);

  const totals = await db.transaction(async (tx) => {
    let clientsCreated = 0;
    let itemsCreated = 0;
    let deliveriesCreated = 0;
    let receiptsCreated = 0;

    const clients = [];
    for (let index = 1; index <= CLIENT_COUNT; index += 1) {
      const email = `client.${String(index).padStart(3, "0")}@synthetic.example.test`;
      const [existing] = await tx
        .select()
        .from(clientsTable)
        .where(eq(clientsTable.email, email));

      if (existing) {
        clients.push(existing);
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
          notes: `[${SEED_MARKER}] Synthetic demo client.`,
        })
        .returning();
      clients.push(client);
      clientsCreated += 1;
    }

    const categories = ["Packaging", "Electronics", "Machinery", "Textiles", "Food"];
    const units = ["box", "pallet", "piece", "carton", "crate"];
    const items = [];
    for (let index = 1; index <= ITEM_COUNT; index += 1) {
      const code = `SYN-ITEM-${String(index).padStart(3, "0")}`;
      const [existing] = await tx
        .select()
        .from(itemsTable)
        .where(eq(itemsTable.name, code));

      if (existing) {
        items.push(existing);
        continue;
      }

      const [item] = await tx
        .insert(itemsTable)
        .values({
          name: code,
          description: `${faker.commerce.productName()} — synthetic demo item (${SEED_MARKER})`,
          category: faker.helpers.arrayElement(categories),
          unitPrice: String(faker.number.int({ min: 250, max: 45000 })),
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
        const trackingNumber = `SYN-FRT-${key}-${sequence}`;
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
            .arrayElements(items, { min: 1, max: 4 })
            .map((item) => {
              const quantity = faker.number.int({ min: 1, max: 14 });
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
              notes: `[${SEED_MARKER}] Synthetic demo shipment.`,
              scheduledDate,
              deliveredAt,
              lineItems,
              createdAt,
              updatedAt: createdAt,
            })
            .returning();
          deliveriesCreated += 1;
        }

        if (delivery.status !== "delivered") continue;

        const receiptNumber = `SYN-RCP-${key}-${sequence}`;
        const [existingReceipt] = await tx
          .select({ id: receiptsTable.id })
          .from(receiptsTable)
          .where(eq(receiptsTable.receiptNumber, receiptNumber));
        if (existingReceipt) continue;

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
          notes: `[${SEED_MARKER}] Synthetic demo receipt.`,
          issuedAt: delivery.deliveredAt ?? delivery.createdAt,
        });
        receiptsCreated += 1;
      }
    }

    return { clientsCreated, itemsCreated, deliveriesCreated, receiptsCreated };
  });

  console.log("Synthetic demo data seeded for June–October 2026.");
  console.table(totals);
}

main()
  .catch((error: unknown) => {
    console.error("Synthetic data seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
