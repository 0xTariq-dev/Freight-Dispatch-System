import { and, eq, lte } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import { db, deliveriesTable, clientsTable, notificationOutboxTable, receiptsTable } from "@workspace/db";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { logger } from "./logger";

const connectors = new ReplitConnectors();
const MAX_ATTEMPTS = 6;
let workerTimer: ReturnType<typeof setInterval> | undefined;
let processing = false;
const EMAIL_ADDRESS_PATTERN = /^[^\s<>\r\n@]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
let senderProfileCache: { emailAddress: string | null; expiresAt: number } | undefined;

type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  idempotencyKey?: string;
};

function safeEmailErrorCode(error: unknown): string {
  if (error instanceof Error && /^gmail_http_[1-5]\d{2}$/.test(error.message)) return error.message;
  if (error instanceof Error && error.message === "email_invalid_recipient") return error.message;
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

async function getGmailSenderEmail(): Promise<string | null> {
  const now = Date.now();
  if (senderProfileCache && senderProfileCache.expiresAt > now) {
    return senderProfileCache.emailAddress;
  }

  try {
    const response = await withEmailTimeout(connectors.proxy("google-mail", "/gmail/v1/users/me/profile", {
      method: "GET",
    }));
    if (!response.ok) {
      senderProfileCache = { emailAddress: null, expiresAt: now + 30_000 };
      return null;
    }
    const profile = await response.json() as { emailAddress?: unknown };
    const emailAddress = typeof profile.emailAddress === "string" && EMAIL_ADDRESS_PATTERN.test(profile.emailAddress)
      ? profile.emailAddress
      : null;
    senderProfileCache = { emailAddress, expiresAt: now + (emailAddress ? 5 * 60_000 : 30_000) };
    return emailAddress;
  } catch {
    senderProfileCache = { emailAddress: null, expiresAt: Date.now() + 30_000 };
    return null;
  }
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
  if (!EMAIL_ADDRESS_PATTERN.test(message.to)) throw new Error("email_invalid_recipient");
  const senderEmail = await getGmailSenderEmail();
  if (!senderEmail) throw new Error("email_provider_not_configured");

  const messageKey = message.idempotencyKey ?? randomUUID();
  const messageKeyDigest = createHash("sha256").update(messageKey).digest("hex");
  const stableMessageId = `global-express-${messageKeyDigest}@${senderEmail.split("@")[1]}`;
  const search = new URLSearchParams({
    q: `in:sent rfc822msgid:${stableMessageId}`,
    maxResults: "1",
  });
  const sentCheck = await withEmailTimeout(connectors.proxy(
    "google-mail",
    `/gmail/v1/users/me/messages?${search.toString()}`,
    { method: "GET" },
  ));
  if (!sentCheck.ok) throw new Error(`gmail_http_${sentCheck.status}`);
  const sentPayload = await sentCheck.json() as { messages?: Array<{ id?: string }> };
  if (Array.isArray(sentPayload.messages) && sentPayload.messages.length > 0) return;

  const cleanSubject = message.subject.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  const encodedSubject = /[^\x20-\x7e]/.test(cleanSubject)
    ? `=?UTF-8?B?${Buffer.from(cleanSubject, "utf8").toString("base64")}?=`
    : cleanSubject;
  const encodedBody = Buffer.from(message.text, "utf8").toString("base64")
    .match(/.{1,76}/g)?.join("\r\n") ?? "";
  const rfc822Message = [
    `From: ${senderEmail}`,
    `To: ${message.to}`,
    `Subject: ${encodedSubject}`,
    `Message-ID: <${stableMessageId}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encodedBody,
  ].join("\r\n");
  const raw = Buffer.from(rfc822Message, "utf8").toString("base64url");
  const response = await withEmailTimeout(connectors.proxy("google-mail", "/gmail/v1/users/me/messages/send", {
    method: "POST",
    body: { raw },
  }));
  if (!response.ok) throw new Error(`gmail_http_${response.status}`);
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
  if (processing || !(await getGmailSenderEmail())) return;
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
        .limit(4)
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
  return Boolean(getCustomerPortalUrl("portal") && await getGmailSenderEmail());
}

export function notificationEventKey(prefix: string, entityId: string | number, eventId: string | number): string {
  return `${prefix}:${entityId}:${eventId}`;
}
