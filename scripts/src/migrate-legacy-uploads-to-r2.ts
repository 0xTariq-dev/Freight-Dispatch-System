import { and, eq, gt, isNotNull, or } from "drizzle-orm";
import {
  db,
  deliveryProofsTable,
  reconciliationImportsTable,
  pool,
} from "@workspace/db";
import {
  privateR2ObjectExists,
  putPrivateR2Object,
  verifyPrivateR2Bucket,
} from "@workspace/cloudflare-r2";

const apply = process.argv.includes("--apply");
const prune = process.argv.includes("--prune");
const BATCH_SIZE = 250;

if (process.env.NODE_ENV !== "development") {
  throw new Error("This migration script only runs against the development database");
}
if (prune && !apply) {
  throw new Error("Use --apply together with --prune to remove legacy database file bytes");
}

async function main(): Promise<void> {
  if (apply) await verifyPrivateR2Bucket();
  let cursor = 0;
  let migratedProofMedia = 0;
  let migratedStatements = 0;
  let prunedProofMedia = 0;
  let prunedStatements = 0;

  while (true) {
    const proofs = await db.select({
      id: deliveryProofsTable.id,
      deliveryId: deliveryProofsTable.deliveryId,
      signatureBytes: deliveryProofsTable.signatureBytes,
      signatureMimeType: deliveryProofsTable.signatureMimeType,
      signatureObjectKey: deliveryProofsTable.signatureObjectKey,
      photoBytes: deliveryProofsTable.photoBytes,
      photoMimeType: deliveryProofsTable.photoMimeType,
      photoObjectKey: deliveryProofsTable.photoObjectKey,
    }).from(deliveryProofsTable)
      .where(and(
        gt(deliveryProofsTable.id, cursor),
        or(
          isNotNull(deliveryProofsTable.signatureBytes),
          isNotNull(deliveryProofsTable.photoBytes),
        ),
      ))
      .orderBy(deliveryProofsTable.id)
      .limit(BATCH_SIZE);
    if (!proofs.length) break;

    for (const proof of proofs) {
      let signatureObjectKey = proof.signatureObjectKey;
      let photoObjectKey = proof.photoObjectKey;
      let clearSignature = false;
      let clearPhoto = false;

      if (proof.signatureBytes) {
        signatureObjectKey ??= `legacy/proofs/${proof.deliveryId}/${proof.id}/signature`;
        if (apply) {
          if (!proof.signatureMimeType) throw new Error(`Proof ${proof.id} has signature bytes but no MIME type`);
          await putPrivateR2Object(signatureObjectKey, proof.signatureBytes, proof.signatureMimeType);
          if (!await privateR2ObjectExists(signatureObjectKey)) throw new Error(`Could not verify signature object for proof ${proof.id}`);
        }
        clearSignature = prune;
        migratedProofMedia += 1;
      } else if (prune && signatureObjectKey) {
        if (apply && !await privateR2ObjectExists(signatureObjectKey)) {
          throw new Error(`Cannot prune proof ${proof.id}: signature object is missing`);
        }
        clearSignature = true;
      }

      if (proof.photoBytes) {
        photoObjectKey ??= `legacy/proofs/${proof.deliveryId}/${proof.id}/photo`;
        if (apply) {
          if (!proof.photoMimeType) throw new Error(`Proof ${proof.id} has photo bytes but no MIME type`);
          await putPrivateR2Object(photoObjectKey, proof.photoBytes, proof.photoMimeType);
          if (!await privateR2ObjectExists(photoObjectKey)) throw new Error(`Could not verify photo object for proof ${proof.id}`);
        }
        clearPhoto = prune;
        migratedProofMedia += 1;
      } else if (prune && photoObjectKey) {
        if (apply && !await privateR2ObjectExists(photoObjectKey)) {
          throw new Error(`Cannot prune proof ${proof.id}: photo object is missing`);
        }
        clearPhoto = true;
      }

      if (apply) {
        await db.update(deliveryProofsTable).set({
          signatureObjectKey,
          photoObjectKey,
          ...(clearSignature ? { signatureBytes: null } : {}),
          ...(clearPhoto ? { photoBytes: null } : {}),
        }).where(eq(deliveryProofsTable.id, proof.id));
        if (clearSignature) prunedProofMedia += 1;
        if (clearPhoto) prunedProofMedia += 1;
      }
    }
    cursor = proofs[proofs.length - 1]!.id;
    if (proofs.length < BATCH_SIZE) break;
  }

  cursor = 0;
  while (true) {
    const imports = await db.select({
      id: reconciliationImportsTable.id,
      fileBytes: reconciliationImportsTable.fileBytes,
      fileObjectKey: reconciliationImportsTable.fileObjectKey,
      mimeType: reconciliationImportsTable.mimeType,
    }).from(reconciliationImportsTable)
      .where(and(
        gt(reconciliationImportsTable.id, cursor),
        isNotNull(reconciliationImportsTable.fileBytes),
      ))
      .orderBy(reconciliationImportsTable.id)
      .limit(BATCH_SIZE);
    if (!imports.length) break;

    for (const record of imports) {
      if (!record.fileBytes) continue;
      const key = record.fileObjectKey ?? `legacy/reconciliation/${record.id}/statement`;
      if (apply) {
        await putPrivateR2Object(key, record.fileBytes, record.mimeType);
        if (!await privateR2ObjectExists(key)) throw new Error(`Could not verify statement object for import ${record.id}`);
        await db.update(reconciliationImportsTable).set({
          fileObjectKey: key,
          ...(prune ? { fileBytes: null } : {}),
        }).where(eq(reconciliationImportsTable.id, record.id));
      }
      migratedStatements += 1;
      if (prune) prunedStatements += 1;
    }
    cursor = imports[imports.length - 1]!.id;
    if (imports.length < BATCH_SIZE) break;
  }

  process.stdout.write(JSON.stringify({
    mode: apply ? (prune ? "migrated-and-pruned" : "migrated-keeping-db-copy") : "dry-run",
    migratedProofMedia,
    migratedStatements,
    prunedProofMedia,
    prunedStatements,
  }, null, 2) + "\n");
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : "Upload migration failed"}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
