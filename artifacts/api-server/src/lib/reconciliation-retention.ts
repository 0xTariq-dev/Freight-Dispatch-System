import { lte } from "drizzle-orm";
import { db, reconciliationImportsTable } from "@workspace/db";
import { logger } from "./logger";

const RETENTION_SWEEP_MS = 24 * 60 * 60 * 1000;

export async function purgeExpiredReconciliationFiles(): Promise<void> {
  const removed = await db.delete(reconciliationImportsTable)
    .where(lte(reconciliationImportsTable.expiresAt, new Date()))
    .returning({ id: reconciliationImportsTable.id });
  if (removed.length) {
    logger.info({ importCount: removed.length }, "Expired reconciliation statement files purged");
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
