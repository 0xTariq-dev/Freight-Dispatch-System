import { eq, lte } from "drizzle-orm";
import { db, reconciliationImportsTable } from "@workspace/db";
import { deletePrivateR2Object } from "@workspace/cloudflare-r2";
import { logger } from "./logger";

const RETENTION_SWEEP_MS = 24 * 60 * 60 * 1000;

export async function purgeExpiredReconciliationFiles(): Promise<void> {
  const expired = await db.select({
    id: reconciliationImportsTable.id,
    fileObjectKey: reconciliationImportsTable.fileObjectKey,
  }).from(reconciliationImportsTable)
    .where(lte(reconciliationImportsTable.expiresAt, new Date()));
  let removedCount = 0;
  for (const record of expired) {
    try {
      if (record.fileObjectKey) await deletePrivateR2Object(record.fileObjectKey);
      const removed = await db.delete(reconciliationImportsTable)
        .where(eq(reconciliationImportsTable.id, record.id))
        .returning({ id: reconciliationImportsTable.id });
      removedCount += removed.length;
    } catch (err) {
      logger.error({ err, importId: record.id }, "Could not purge expired reconciliation statement file");
    }
  }
  if (removedCount) {
    logger.info({ importCount: removedCount }, "Expired reconciliation statement files purged");
  }
}

export function startReconciliationRetentionJob(): void {
  void purgeExpiredReconciliationFiles().catch((err) => {
    logger.error({ err }, "Initial reconciliation retention sweep failed");
  });
  const timer = setInterval(() => {
    void purgeExpiredReconciliationFiles().catch((err) => {
      logger.error({ err }, "Reconciliation retention sweep failed");
    });
  }, RETENTION_SWEEP_MS);
  timer.unref();
}
