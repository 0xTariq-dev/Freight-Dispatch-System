import { and, isNotNull, lt, or } from "drizzle-orm";
import {
  customerPortalAuthTokensTable,
  customerPortalChallengesTable,
  customerPortalSessionsTable,
  db,
  deliveryFailuresTable,
  deliveryMilestonesTable,
} from "@workspace/db";
import { logger } from "./logger";

let timer: ReturnType<typeof setInterval> | undefined;
let cleaning = false;

async function cleanupExpiredData(): Promise<void> {
  if (cleaning) return;
  cleaning = true;
  try {
    const now = new Date();
    const gpsCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60_000);
    await db.update(deliveryMilestonesTable)
      .set({ latitude: null, longitude: null, accuracyMeters: null })
      .where(and(
        lt(deliveryMilestonesTable.occurredAt, gpsCutoff),
        or(
          isNotNull(deliveryMilestonesTable.latitude),
          isNotNull(deliveryMilestonesTable.longitude),
          isNotNull(deliveryMilestonesTable.accuracyMeters),
        ),
      ));
    await db.update(deliveryFailuresTable)
      .set({ latitude: null, longitude: null, accuracyMeters: null })
      .where(and(
        lt(deliveryFailuresTable.occurredAt, gpsCutoff),
        or(
          isNotNull(deliveryFailuresTable.latitude),
          isNotNull(deliveryFailuresTable.longitude),
          isNotNull(deliveryFailuresTable.accuracyMeters),
        ),
      ));
    await db.delete(customerPortalChallengesTable)
      .where(lt(customerPortalChallengesTable.expiresAt, new Date(now.getTime() - 24 * 60 * 60_000)));
    await db.delete(customerPortalAuthTokensTable)
      .where(lt(customerPortalAuthTokensTable.expiresAt, new Date(now.getTime() - 7 * 24 * 60 * 60_000)));
    await db.delete(customerPortalSessionsTable)
      .where(lt(customerPortalSessionsTable.expiresAt, now));
  } catch {
    logger.error({
      event: "customer_data_retention_cleanup_failed",
      errorCode: "retention_cleanup_failed",
    }, "Customer data retention cleanup failed");
  } finally {
    cleaning = false;
  }
}

export function startCustomerDataRetentionJob(): void {
  if (timer) return;
  void cleanupExpiredData();
  timer = setInterval(() => void cleanupExpiredData(), 24 * 60 * 60_000);
  timer.unref?.();
}
