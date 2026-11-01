import { and, eq, lte } from "drizzle-orm";
import { db, deliveriesTable, clientsTable, notificationOutboxTable, receiptsTable } from "@workspace/db";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { logger } from "./logger";

const connectors = new ReplitConnectors();
const MAX_ATTEMPTS = 6;
let workerTimer: ReturnType<typeof setInterval> | undefined;
let processing = false;

type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  idempotencyKey?: string;
};

function safeEmailErrorCode(error: unknown): string {
  if (error instanceof Error && /^resend_http_[1-5]\d{2}$/.test(error.message)) return error.message;
  if (error instanceof Error && (error.message === "email_provider_timeout"
    || error.name === "AbortError" || error.name === "TimeoutError")) return "email_provider_timeout";
  return "email_provider_unavailable";
}

async function withEmailTimeout<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("email_provider_timeout")), 10_000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getSenderConfiguration(): { from: string } | null {
  const from = process.env.RESEND_FROM_EMAIL;
  if (!from || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) return null;
  return { from };
}

export function getCustomerPortalUrl(path: string): string | null {
  const configured = process.env.GLOBAL_EXPRESS_PUBLIC_URL;
  let baseUrl = configured;
  if (!baseUrl && process.env.NODE_ENV !== "production") {
    const devDomain = process.env.REPLIT_DEV_DOMAIN;
    if (devDomain && /^[a-z0-9.-]+$/i.test(devDomain)) baseUrl = `https://${devDomain}`;
  }
  if (!baseUrl) return null;
  try {
    const url = new URL(baseUrl);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      return null;
    }
    return new URL(path.replace(/^\/+/, ""), `${url.toString().replace(/\/+$/, "")}/`).toString();
  } catch {
    return null;
  }
}

async function sendEmail(message: EmailMessage): Promise<void> {
  const config = getSenderConfiguration();
  if (!config) throw new Error("email_provider_not_configured");

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (message.idempotencyKey) headers["Idempotency-Key"] = message.idempotencyKey;
  const response = await withEmailTimeout(connectors.proxy("resend", "/emails", {
    method: "POST",
    headers,
    body: {
      from: config.from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
    },
  }));
  if (!response.ok) throw new Error(`resend_http_${response.status}`);
}

export async function sendCustomerPortalEmail(message: EmailMessage): Promise<void> {
  await sendEmail(message);
}

export async function enqueueCustomerNotification(eventKey: string, message: EmailMessage): Promise<void> {
  await db.insert(notificationOutboxTable).values({
    eventKey,
    recipientEmail: message.to,
    subject: message.subject,
    textBody: message.text,
  }).onConflictDoNothing({ target: notificationOutboxTable.eventKey });
}

export async function enqueueShipmentCustomerEmail(
  deliveryId: number,
  eventKey: string,
  subject: string,
  body: string,
): Promise<void> {
  const [record] = await db.select({
    trackingNumber: deliveriesTable.trackingNumber,
    email: clientsTable.email,
  }).from(deliveriesTable)
    .innerJoin(clientsTable, eq(deliveriesTable.clientId, clientsTable.id))
    .where(eq(deliveriesTable.id, deliveryId))
    .limit(1);
  if (!record?.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email)) return;
  await enqueueCustomerNotification(eventKey, {
    to: record.email,
    subject,
    text: `${body}\nTracking number: ${record.trackingNumber}`,
  });
}

export async function enqueueReceiptCustomerEmail(
  receiptId: number,
  eventKey: string,
  subject: string,
  body: string,
): Promise<void> {
  const [receipt] = await db.select({
    receiptNumber: receiptsTable.receiptNumber,
    email: receiptsTable.clientEmail,
    deliveryIds: receiptsTable.deliveryIds,
    deliveryId: receiptsTable.deliveryId,
  }).from(receiptsTable).where(eq(receiptsTable.id, receiptId)).limit(1);
  if (!receipt?.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(receipt.email)) return;
  const shipmentIds = receipt.deliveryIds?.length ? receipt.deliveryIds : [receipt.deliveryId];
  const [shipment] = await db.select({ trackingNumber: deliveriesTable.trackingNumber })
    .from(deliveriesTable).where(eq(deliveriesTable.id, shipmentIds[0] ?? receipt.deliveryId)).limit(1);
  await enqueueCustomerNotification(eventKey, {
    to: receipt.email,
    subject,
    text: `${body}\nReceipt number: ${receipt.receiptNumber}${shipment ? `\nTracking number: ${shipment.trackingNumber}` : ""}`,
  });
}

async function processOutboxBatch(): Promise<void> {
  if (processing || !getSenderConfiguration()) return;
  processing = true;
  try {
    const now = new Date();
    const messages = await db.transaction(async (tx) => {
      // Recover claims left by a terminated process and claim a bounded batch.
      await tx.update(notificationOutboxTable)
        .set({ status: "pending", nextAttemptAt: now })
        .where(and(
          eq(notificationOutboxTable.status, "sending"),
          lte(notificationOutboxTable.nextAttemptAt, new Date(now.getTime() - 10 * 60_000)),
        ));
      const rows = await tx.select().from(notificationOutboxTable)
        .where(and(
          eq(notificationOutboxTable.status, "pending"),
          lte(notificationOutboxTable.nextAttemptAt, now),
        ))
        .orderBy(notificationOutboxTable.id)
        .limit(10)
        .for("update", { skipLocked: true });
      for (const row of rows) {
        await tx.update(notificationOutboxTable)
          .set({ status: "sending", attempts: row.attempts + 1, nextAttemptAt: new Date(now.getTime() + 10 * 60_000) })
          .where(eq(notificationOutboxTable.id, row.id));
      }
      return rows.map((row) => ({ ...row, attempts: row.attempts + 1 }));
    });

    for (const message of messages) {
      try {
        await sendEmail({
          to: message.recipientEmail,
          subject: message.subject,
          text: message.textBody,
          idempotencyKey: `customer-outbox-${message.id}`,
        });
        await db.update(notificationOutboxTable)
          .set({
            status: "sent",
            recipientEmail: "",
            subject: "",
            textBody: "",
            lastErrorCode: null,
            sentAt: new Date(),
          })
          .where(eq(notificationOutboxTable.id, message.id));
      } catch (error) {
        const attempt = message.attempts;
        const errorCode = safeEmailErrorCode(error);
        const terminal = attempt >= MAX_ATTEMPTS;
        const retryDelay = Math.min(60, 2 ** attempt) * 60_000;
        await db.update(notificationOutboxTable)
          .set({
            status: terminal ? "failed" : "pending",
            nextAttemptAt: new Date(Date.now() + retryDelay),
            lastErrorCode: errorCode,
          })
          .where(eq(notificationOutboxTable.id, message.id));
        logger.error({
          event: "customer_email_delivery_failed",
          outboxId: message.id,
          attempt,
          errorCode,
        }, "Customer notification email delivery failed");
      }
    }

    await db.delete(notificationOutboxTable)
      .where(and(
        eq(notificationOutboxTable.status, "sent"),
        lte(notificationOutboxTable.sentAt, new Date(Date.now() - 30 * 24 * 60 * 60_000)),
      ));
    await db.delete(notificationOutboxTable)
      .where(and(
        eq(notificationOutboxTable.status, "failed"),
        lte(notificationOutboxTable.createdAt, new Date(Date.now() - 7 * 24 * 60 * 60_000)),
      ));
  } catch {
    logger.error({
      event: "customer_email_outbox_worker_failed",
      errorCode: "outbox_worker_failed",
    }, "Customer email outbox batch failed");
  } finally {
    processing = false;
  }
}

export function startCustomerEmailOutboxWorker(): void {
  if (workerTimer) return;
  // Ensure the worker is still started when credentials are added after boot.
  workerTimer = setInterval(() => void processOutboxBatch(), 5_000);
  workerTimer.unref?.();
  void processOutboxBatch();
}

export async function hasCustomerEmailConfiguration(): Promise<boolean> {
  return Boolean(getSenderConfiguration() && getCustomerPortalUrl("portal"));
}

export function notificationEventKey(prefix: string, entityId: string | number, eventId: string | number): string {
  return `${prefix}:${entityId}:${eventId}`;
}
