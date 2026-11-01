import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import {
  auditEventsTable,
  db,
  receiptsTable,
  receiptRefundsTable,
  reconciliationImportsTable,
  reconciliationTransactionsTable,
} from "@workspace/db";

const router: IRouter = Router();
const MAX_CSV_BYTES = 5 * 1024 * 1024;
const MAX_CSV_ROWS = 5000;
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const providerAttempts = new Map<string, { count: number; resetAt: number }>();
const importSchema = z.object({
  originalFileName: z.string().trim().min(1).max(180).regex(/\.csv$/i),
  mimeType: z.enum(["text/csv", "text/plain", "application/vnd.ms-excel"]),
  fileBase64: z.string().min(1).max(7_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
});
const stripeSyncSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
});
const paymobLookupSchema = z.object({
  reference: z.string().trim().min(1).max(120),
});
const confirmSchema = z.object({ receiptId: z.number().int().positive() });

function checkProviderLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const current = providerAttempts.get(key);
  if (!current || current.resetAt <= now) {
    providerAttempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

function stripeMinorUnitFactor(currency: string): number {
  const code = currency.toUpperCase();
  if (["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"].includes(code)) {
    return 1;
  }
  if (["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"].includes(code)) return 1000;
  return 100;
}

function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' && quoted && text[index + 1] === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some((part) => part.length)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field");
  row.push(cell.trim());
  if (row.some((part) => part.length)) rows.push(row);
  return rows;
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

function headerIndex(headers: string[], choices: string[]): number {
  return headers.findIndex((header) => choices.includes(header));
}

function parseStatement(bytes: Buffer) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\uFEFF/, "");
  const rows = csvRows(text);
  if (rows.length < 2 || rows.length > MAX_CSV_ROWS + 1) {
    throw new Error(`CSV must contain 1–${MAX_CSV_ROWS} transaction rows`);
  }
  const headers = rows[0]!.map(normalizeHeader);
  const dateIndex = headerIndex(headers, ["date", "timestamp", "transaction_date", "created_at", "time"]);
  const amountIndex = headerIndex(headers, ["amount", "value", "amount_egp", "transaction_amount"]);
  const referenceIndex = headerIndex(headers, ["reference", "transaction_id", "id", "order_id", "merchant_order_id", "receipt_number"]);
  const currencyIndex = headerIndex(headers, ["currency", "ccy"]);
  const descriptionIndex = headerIndex(headers, ["description", "details", "memo", "narrative"]);
  const typeIndex = headerIndex(headers, ["type", "direction", "transaction_type"]);
  if (dateIndex < 0 || amountIndex < 0 || referenceIndex < 0) {
    throw new Error("CSV needs date, amount, and reference columns");
  }
  const parsed = rows.slice(1).map((row, rowIndex) => {
    const rawDate = row[dateIndex] ?? "";
    const date = new Date(rawDate);
    const rawAmount = (row[amountIndex] ?? "").replace(/[,\s]/g, "");
    const amount = Number(rawAmount);
    const reference = (row[referenceIndex] ?? "").trim().slice(0, 160);
    const currency = ((currencyIndex >= 0 ? row[currencyIndex] : "EGP") || "EGP").trim().toUpperCase();
    const rawType = (typeIndex >= 0 ? row[typeIndex] : "").trim().toLowerCase();
    if (!Number.isFinite(date.getTime()) || !Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 1_000_000_000) {
      throw new Error(`Invalid date or amount on CSV row ${rowIndex + 2}`);
    }
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new Error(`Invalid currency on CSV row ${rowIndex + 2}`);
    }
    const isRefund = amount < 0 || /refund|reversal|chargeback|debit/.test(rawType);
    return {
      occurredAt: date,
      amount: Math.abs(amount).toFixed(2),
      currency,
      direction: isRefund ? "refund" : "payment",
      reference: reference || null,
      description: (descriptionIndex >= 0 ? row[descriptionIndex] : "").trim().slice(0, 300) || null,
      rowIndex,
    };
  });
  return parsed;
}

async function loadReceiptCandidates() {
  return db.select({
    id: receiptsTable.id,
    receiptNumber: receiptsTable.receiptNumber,
    trackingNumber: receiptsTable.trackingNumber,
    totalAmount: receiptsTable.totalAmount,
  }).from(receiptsTable);
}

function suggestReceiptFromCandidates(
  receipts: Awaited<ReturnType<typeof loadReceiptCandidates>>,
  reference: string | null,
  amount: number,
  currency: string,
) {
  if (currency !== "EGP") return null;
  const ref = reference?.trim().toLowerCase();
  const exact = ref
    ? receipts.find((receipt) =>
      receipt.receiptNumber.toLowerCase() === ref ||
      receipt.trackingNumber.toLowerCase() === ref,
    )
    : undefined;
  if (exact) return exact.id;
  const amountMatches = receipts.filter((receipt) => Math.abs(Number(receipt.totalAmount) - amount) <= 0.01);
  return amountMatches.length === 1 ? amountMatches[0]!.id : null;
}

async function suggestReceipt(reference: string | null, amount: number, currency: string) {
  return suggestReceiptFromCandidates(await loadReceiptCandidates(), reference, amount, currency);
}

async function saveTransaction(
  input: {
  source: string;
  externalId: string;
  reference: string | null;
  occurredAt: Date;
  amount: number;
  currency: string;
  direction: string;
  description: string | null;
  importId?: number | null;
  },
  receiptCandidates?: Awaited<ReturnType<typeof loadReceiptCandidates>>,
) {
  const suggestedReceiptId = receiptCandidates
    ? suggestReceiptFromCandidates(receiptCandidates, input.reference, input.amount, input.currency)
    : await suggestReceipt(input.reference, input.amount, input.currency);
  const [transaction] = await db.insert(reconciliationTransactionsTable).values({
    source: input.source,
    externalId: input.externalId,
    reference: input.reference,
    occurredAt: input.occurredAt,
    amount: input.amount.toFixed(2),
    currency: input.currency.toUpperCase(),
    direction: input.direction,
    description: input.description,
    importId: input.importId ?? null,
    suggestedReceiptId,
    matchStatus: suggestedReceiptId ? "suggested" : "unmatched",
  }).onConflictDoNothing().returning();
  return transaction ?? null;
}

function toSafeTransaction(record: typeof reconciliationTransactionsTable.$inferSelect) {
  return {
    id: record.id,
    source: record.source,
    externalId: record.externalId,
    reference: record.reference,
    occurredAt: record.occurredAt,
    amount: Number(record.amount),
    currency: record.currency,
    direction: record.direction,
    description: record.description,
    importId: record.importId,
    suggestedReceiptId: record.suggestedReceiptId,
    matchedReceiptId: record.matchedReceiptId,
    matchStatus: record.matchStatus,
    matchedAt: record.matchedAt,
  };
}

router.get("/reconciliation/summary", async (_req, res): Promise<void> => {
  const [receipts, transactions, refunds] = await Promise.all([
    db.select({
      id: receiptsTable.id,
      status: receiptsTable.status,
      totalAmount: receiptsTable.totalAmount,
    }).from(receiptsTable),
    db.select({ matchStatus: reconciliationTransactionsTable.matchStatus }).from(reconciliationTransactionsTable),
    db.select({ amount: receiptRefundsTable.amount }).from(receiptRefundsTable),
  ]);
  const paidStatuses = new Set(["paid", "refund_partial", "refund_full"]);
  const grossPaid = receipts
    .filter((receipt) => paidStatuses.has(receipt.status))
    .reduce((sum, receipt) => sum + Number(receipt.totalAmount), 0);
  const refundedValue = refunds.reduce((sum, refund) => sum + Number(refund.amount), 0);
  res.json({
    receiptCount: receipts.length,
    receiptValue: grossPaid,
    netRevenue: grossPaid - refundedValue,
    paidCount: receipts.filter((receipt) => paidStatuses.has(receipt.status)).length,
    refundedValue,
    pendingMatches: transactions.filter((row) => row.matchStatus === "suggested").length,
    confirmedMatches: transactions.filter((row) => row.matchStatus === "confirmed").length,
  });
});

router.get("/reconciliation/transactions", async (req, res): Promise<void> => {
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  const source = typeof req.query.source === "string" ? req.query.source : undefined;
  const conditions = [];
  if (status && ["unmatched", "suggested", "confirmed", "ignored"].includes(status)) {
    conditions.push(eq(reconciliationTransactionsTable.matchStatus, status));
  }
  if (source && ["bank_csv", "stripe", "paymob"].includes(source)) {
    conditions.push(eq(reconciliationTransactionsTable.source, source));
  }
  const records = await db.select().from(reconciliationTransactionsTable)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(reconciliationTransactionsTable.occurredAt))
    .limit(500);
  res.json(records.map(toSafeTransaction));
});

router.get("/reconciliation/imports", async (_req, res): Promise<void> => {
  const imports = await db.select({
    id: reconciliationImportsTable.id,
    source: reconciliationImportsTable.source,
    originalFileName: reconciliationImportsTable.originalFileName,
    fileSizeBytes: reconciliationImportsTable.fileSizeBytes,
    rowCount: reconciliationImportsTable.rowCount,
    importedAt: reconciliationImportsTable.importedAt,
    expiresAt: reconciliationImportsTable.expiresAt,
  }).from(reconciliationImportsTable)
    .orderBy(desc(reconciliationImportsTable.importedAt)).limit(100);
  res.json(imports);
});

router.get("/reconciliation/imports/:id/file", async (req, res): Promise<void> => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid import id" });
    return;
  }
  const [record] = await db.select({
    originalFileName: reconciliationImportsTable.originalFileName,
    mimeType: reconciliationImportsTable.mimeType,
    fileBytes: reconciliationImportsTable.fileBytes,
    expiresAt: reconciliationImportsTable.expiresAt,
  }).from(reconciliationImportsTable)
    .where(eq(reconciliationImportsTable.id, id.data)).limit(1);
  if (!record || record.expiresAt <= new Date()) {
    res.status(404).json({ error: "The retained statement was not found or has expired" });
    return;
  }
  const safeName = record.originalFileName.replace(/[^\x20-\x7E"\\]/g, "_").replace(/["\\]/g, "_");
  const encodedName = encodeURIComponent(record.originalFileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  res.setHeader("Content-Type", record.mimeType);
  res.setHeader("Content-Disposition", `attachment; filename="${safeName}"; filename*=UTF-8''${encodedName}`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.send(record.fileBytes);
});

router.post("/reconciliation/imports", async (req, res): Promise<void> => {
  const userId = req.user?.id ?? "unknown";
  if (!checkProviderLimit(`csv:${userId}`, 5, 60 * 60 * 1000)) {
    res.status(429).json({ error: "Import limit reached. Try again later." });
    return;
  }
  const parsed = importSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Choose a CSV file with date, amount, and reference columns" });
    return;
  }
  const bytes = Buffer.from(parsed.data.fileBase64, "base64");
  if (!bytes.length || bytes.byteLength > MAX_CSV_BYTES || bytes.toString("base64") !== parsed.data.fileBase64) {
    res.status(400).json({ error: "CSV file is empty, invalid, or larger than 5 MB" });
    return;
  }
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const [existingImport] = await db.select({
    id: reconciliationImportsTable.id,
    rowCount: reconciliationImportsTable.rowCount,
    importedAt: reconciliationImportsTable.importedAt,
  }).from(reconciliationImportsTable)
    .where(eq(reconciliationImportsTable.sha256, sha256)).limit(1);
  if (existingImport) {
    res.status(200).json({ duplicate: true, importId: existingImport.id, rowCount: existingImport.rowCount });
    return;
  }

  let rows: ReturnType<typeof parseStatement>;
  try {
    rows = parseStatement(bytes);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Unable to parse CSV" });
    return;
  }
  const receiptCandidates = await loadReceiptCandidates();
  const created = await db.transaction(async (tx) => {
    const [statement] = await tx.insert(reconciliationImportsTable).values({
      source: "bank_csv",
      originalFileName: parsed.data.originalFileName,
      mimeType: parsed.data.mimeType,
      fileSizeBytes: bytes.byteLength,
      sha256,
      fileBytes: bytes,
      rowCount: rows.length,
      uploadedBy: req.user?.id ?? null,
      expiresAt: new Date(Date.now() + YEAR_MS),
    }).returning();
    if (!statement) throw new Error("Statement import insert failed");
    let insertedCount = 0;
    for (const row of rows) {
      const suggestedReceiptId = suggestReceiptFromCandidates(
        receiptCandidates,
        row.reference,
        Number(row.amount),
        row.currency,
      );
      const [inserted] = await tx.insert(reconciliationTransactionsTable).values({
        source: "bank_csv",
        externalId: `bank:${sha256}:${row.rowIndex}`,
        reference: row.reference,
        occurredAt: row.occurredAt,
        amount: row.amount,
        currency: row.currency,
        direction: row.direction,
        description: row.description,
        importId: statement.id,
        suggestedReceiptId,
        matchStatus: suggestedReceiptId ? "suggested" : "unmatched",
      }).onConflictDoNothing().returning({ id: reconciliationTransactionsTable.id });
      if (inserted) insertedCount += 1;
    }
    await tx.insert(auditEventsTable).values({
      actorUserId: req.user?.id ?? null,
      action: "reconciliation.statement_imported",
      entityType: "reconciliation_import",
      entityId: statement.id,
      entityLabel: parsed.data.originalFileName,
      details: { rowCount: insertedCount, bytes: bytes.byteLength },
    });
    return { statement, insertedCount };
  });
  res.status(201).json({
    duplicate: false,
    importId: created.statement.id,
    rowCount: created.insertedCount,
    expiresAt: created.statement.expiresAt,
  });
});

router.post("/reconciliation/providers/stripe/sync", async (req, res): Promise<void> => {
  const userId = req.user?.id ?? "unknown";
  if (!checkProviderLimit(`stripe:${userId}`, 5, 60 * 60 * 1000)) {
    res.status(429).json({ error: "Stripe sync limit reached. Try again later." });
    return;
  }
  const parsed = stripeSyncSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide a valid date range" });
    return;
  }
  const start = new Date(`${parsed.data.from}T00:00:00.000Z`);
  const end = new Date(`${parsed.data.to}T23:59:59.999Z`);
  if (start > end || end.getTime() - start.getTime() > 366 * 24 * 60 * 60 * 1000) {
    res.status(400).json({ error: "Date range must be ordered and no longer than 366 days" });
    return;
  }
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) {
    res.status(503).json({ error: "Stripe reconciliation is not configured" });
    return;
  }
  let startingAfter = "";
  let insertedCount = 0;
  const receiptCandidates = await loadReceiptCandidates();
  try {
    for (let page = 0; page < 10; page += 1) {
      const url = new URL("https://api.stripe.com/v1/charges");
      url.searchParams.set("limit", "100");
      url.searchParams.set("created[gte]", String(Math.floor(start.getTime() / 1000)));
      url.searchParams.set("created[lte]", String(Math.floor(end.getTime() / 1000)));
      if (startingAfter) url.searchParams.set("starting_after", startingAfter);
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) {
        req.log.warn({ status: response.status }, "Stripe reconciliation request rejected");
        res.status(502).json({ error: "Stripe could not provide transactions for that range" });
        return;
      }
      const payload = await response.json() as {
        data?: Array<{
          id?: string; amount?: number; currency?: string;
          created?: number; paid?: boolean; refunded?: boolean; description?: string | null;
          metadata?: Record<string, string>; failure_code?: string | null;
        }>;
        has_more?: boolean;
      };
      const charges = Array.isArray(payload.data) ? payload.data : [];
      for (const charge of charges) {
        if (!charge.id || !Number.isFinite(charge.amount) || !Number.isFinite(charge.created)) continue;
        const currency = (charge.currency || "egp").toUpperCase();
        const major = stripeMinorUnitFactor(currency);
        const reference = charge.metadata?.receipt_number || charge.metadata?.receiptNumber || null;
        if (charge.paid && !charge.failure_code) {
          const transaction = await saveTransaction({
            source: "stripe",
            externalId: charge.id,
            reference,
            occurredAt: new Date(charge.created! * 1000),
            amount: charge.amount! / major,
            currency,
            direction: "payment",
            description: charge.description?.slice(0, 300) ?? null,
          }, receiptCandidates);
          if (transaction) insertedCount += 1;
        }
      }
      if (!payload.has_more || charges.length === 0) break;
      startingAfter = charges.at(-1)?.id ?? "";
      if (!startingAfter) break;
    }

    startingAfter = "";
    for (let page = 0; page < 10; page += 1) {
      const url = new URL("https://api.stripe.com/v1/refunds");
      url.searchParams.set("limit", "100");
      url.searchParams.set("created[gte]", String(Math.floor(start.getTime() / 1000)));
      url.searchParams.set("created[lte]", String(Math.floor(end.getTime() / 1000)));
      if (startingAfter) url.searchParams.set("starting_after", startingAfter);
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) {
        req.log.warn({ status: response.status }, "Stripe refund reconciliation request rejected");
        res.status(502).json({ error: "Stripe could not provide refunds for that range" });
        return;
      }
      const payload = await response.json() as {
        data?: Array<{
          id?: string;
          amount?: number;
          currency?: string;
          created?: number;
          status?: string;
          charge?: string | { id?: string };
          description?: string | null;
          metadata?: Record<string, string>;
        }>;
        has_more?: boolean;
      };
      const refunds = Array.isArray(payload.data) ? payload.data : [];
      for (const refund of refunds) {
        if (refund.status !== "succeeded" || !refund.id || !Number.isFinite(refund.amount) || !Number.isFinite(refund.created)) continue;
        const currency = (refund.currency || "egp").toUpperCase();
        const chargeId = typeof refund.charge === "string" ? refund.charge : refund.charge?.id;
        const reference = refund.metadata?.receipt_number || refund.metadata?.receiptNumber || chargeId || null;
        const transaction = await saveTransaction({
          source: "stripe",
          externalId: refund.id,
          reference,
          occurredAt: new Date(refund.created! * 1000),
          amount: refund.amount! / stripeMinorUnitFactor(currency),
          currency,
          direction: "refund",
          description: refund.description?.slice(0, 300) ?? "Stripe refund",
        }, receiptCandidates);
        if (transaction) insertedCount += 1;
      }
      if (!payload.has_more || refunds.length === 0) break;
      startingAfter = refunds.at(-1)?.id ?? "";
      if (!startingAfter) break;
    }
  } catch (error) {
    req.log.error({ err: error, userId }, "Stripe reconciliation sync failed");
    res.status(502).json({ error: "Stripe sync failed; try again shortly" });
    return;
  }
  await db.insert(auditEventsTable).values({
    actorUserId: req.user?.id ?? null,
    action: "reconciliation.provider_synced",
    entityType: "provider",
    entityId: 0,
    entityLabel: "Stripe",
    details: { source: "stripe", from: parsed.data.from, to: parsed.data.to, insertedCount },
  });
  res.json({ source: "stripe", insertedCount });
});

router.post("/reconciliation/providers/paymob/lookup", async (req, res): Promise<void> => {
  const userId = req.user?.id ?? "unknown";
  if (!checkProviderLimit(`paymob:${userId}`, 20, 60 * 60 * 1000)) {
    res.status(429).json({ error: "Paymob lookup limit reached. Try again later." });
    return;
  }
  const parsed = paymobLookupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid Paymob lookup" });
    return;
  }
  const apiKey = process.env.PAYMOB_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: "Paymob reconciliation is not configured" });
    return;
  }
  try {
    const tokenResponse = await fetch("https://accept.paymob.com/api/auth/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: apiKey }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!tokenResponse.ok) {
      req.log.warn({ status: tokenResponse.status }, "Paymob authentication request rejected");
      res.status(502).json({ error: "Paymob authentication failed" });
      return;
    }
    const tokenPayload = await tokenResponse.json() as { token?: unknown };
    if (typeof tokenPayload.token !== "string" || tokenPayload.token.length > 4096) {
      res.status(502).json({ error: "Paymob returned an invalid authentication response" });
      return;
    }
    const inquiryResponse = await fetch("https://accept.paymob.com/api/ecommerce/orders/transaction_inquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        auth_token: tokenPayload.token,
        merchant_order_id: parsed.data.reference,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!inquiryResponse.ok) {
      req.log.warn({ status: inquiryResponse.status }, "Paymob transaction inquiry rejected");
      res.status(502).json({ error: "Paymob could not find that transaction reference" });
      return;
    }
    const data = await inquiryResponse.json() as Record<string, unknown>;
    const transaction = (data.transaction && typeof data.transaction === "object"
      ? data.transaction : data) as Record<string, unknown>;
    const externalId = String(transaction.id ?? transaction.transaction_id ?? "");
    const amountCents = Number(transaction.amount_cents ?? transaction.amount_cents_int);
    const createdAtValue = transaction.created_at;
    const timestamp = Number(transaction.created_at_timestamp);
    const occurredAt = typeof createdAtValue === "string"
      ? new Date(createdAtValue)
      : Number.isFinite(timestamp) ? new Date(timestamp * 1000) : new Date(Number.NaN);
    if (!externalId || !Number.isSafeInteger(amountCents) || amountCents <= 0 || !Number.isFinite(occurredAt.getTime())) {
      res.status(502).json({ error: "Paymob returned incomplete transaction details" });
      return;
    }
    const currency = typeof transaction.currency === "string" ? transaction.currency.toUpperCase() : "EGP";
    if (!/^[A-Z]{3}$/.test(currency)) {
      res.status(502).json({ error: "Paymob returned an invalid currency" });
      return;
    }
    const reference = parsed.data.reference
      ?? String(transaction.merchant_order_id ?? transaction.order_id ?? "");
    const refundType = transaction.is_refund === true || String(transaction.type ?? "").toLowerCase() === "refund";
    const amount = amountCents / 100;
    const insertedTransaction = await saveTransaction({
      source: "paymob",
      externalId,
      reference: reference || null,
      occurredAt,
      amount,
      currency,
      direction: refundType ? "refund" : "payment",
      description: refundType ? "Paymob refund" : "Paymob payment",
    });
    let inserted = Boolean(insertedTransaction);
    const refundedCents = Number(
      transaction.refunded_amount_cents ??
      transaction.amount_refunded_cents ??
      (transaction.is_refunded === true ? amountCents : 0),
    );
    if (!refundType && Number.isSafeInteger(refundedCents) && refundedCents > 0) {
      const refundInserted = await saveTransaction({
        source: "paymob",
        externalId: `${externalId}:refund`,
        reference: reference || null,
        occurredAt,
        amount: refundedCents / 100,
        currency,
        direction: "refund",
        description: "Paymob refund",
      });
      inserted = Boolean(inserted || refundInserted);
    }
    const [saved] = await db.select().from(reconciliationTransactionsTable)
      .where(and(
        eq(reconciliationTransactionsTable.source, "paymob"),
        eq(reconciliationTransactionsTable.externalId, externalId),
      )).limit(1);
    await db.insert(auditEventsTable).values({
      actorUserId: req.user?.id ?? null,
      action: "reconciliation.provider_synced",
      entityType: "provider",
      entityId: 0,
      entityLabel: "Paymob",
      details: { source: "paymob", inserted: Boolean(inserted) },
    });
    res.json({ transaction: saved ? toSafeTransaction(saved) : null, duplicate: !inserted });
  } catch (error) {
    req.log.error({ err: error, userId }, "Paymob transaction lookup failed");
    res.status(502).json({ error: "Paymob lookup failed; try again shortly" });
  }
});

router.post("/reconciliation/transactions/:id/confirm", async (req, res): Promise<void> => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  const input = confirmSchema.safeParse(req.body);
  if (!id.success || !input.success) {
    res.status(400).json({ error: "Select a valid transaction and receipt" });
    return;
  }
  const [receipt] = await db.select({
    id: receiptsTable.id,
    receiptNumber: receiptsTable.receiptNumber,
  }).from(receiptsTable).where(eq(receiptsTable.id, input.data.receiptId)).limit(1);
  if (!receipt) {
    res.status(404).json({ error: "Receipt not found" });
    return;
  }
  const [transaction] = await db.select().from(reconciliationTransactionsTable)
    .where(eq(reconciliationTransactionsTable.id, id.data)).limit(1);
  if (!transaction) {
    res.status(404).json({ error: "Transaction not found" });
    return;
  }
  if (transaction.matchStatus === "confirmed") {
    res.status(409).json({ error: "This transaction is already reconciled" });
    return;
  }
  const [updated] = await db.update(reconciliationTransactionsTable).set({
    matchedReceiptId: receipt.id,
    matchStatus: "confirmed",
    matchedBy: req.user?.id ?? null,
    matchedAt: new Date(),
  }).where(eq(reconciliationTransactionsTable.id, transaction.id)).returning();
  await db.insert(auditEventsTable).values({
    actorUserId: req.user?.id ?? null,
    action: "reconciliation.match_confirmed",
    entityType: "reconciliation_transaction",
    entityId: transaction.id,
    entityLabel: transaction.externalId ?? String(transaction.id),
    relatedEntityType: "receipt",
    relatedEntityId: receipt.id,
    relatedEntityLabel: receipt.receiptNumber,
    details: { source: transaction.source, amount: Number(transaction.amount), direction: transaction.direction },
  });
  res.json(updated ? toSafeTransaction(updated) : null);
});

router.post("/reconciliation/transactions/:id/dismiss", async (req, res): Promise<void> => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid transaction id" });
    return;
  }
  const [transaction] = await db.update(reconciliationTransactionsTable).set({
    matchStatus: "ignored",
    suggestedReceiptId: null,
  }).where(eq(reconciliationTransactionsTable.id, id.data)).returning();
  if (!transaction) {
    res.status(404).json({ error: "Transaction not found" });
    return;
  }
  res.json(toSafeTransaction(transaction));
});

export default router;
