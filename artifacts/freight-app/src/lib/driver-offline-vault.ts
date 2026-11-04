export type DriverOfflineActionKind = 'milestone' | 'proof' | 'failure';

export type DriverOfflineAction = {
  id: string;
  deliveryId: number;
  kind: DriverOfflineActionKind;
  payload: Record<string, unknown>;
  queuedAt: string;
};

type EncryptedRecord = {
  key: string;
  iv: ArrayBuffer;
  ciphertext: ArrayBuffer;
};

type VaultMetadata = {
  key: 'metadata';
  userId: string;
  mode?: 'managed';
  deviceKey?: CryptoKey;
  salt?: ArrayBuffer;
  verifier: EncryptedRecord;
  lastOnlineAt: number;
};

export type DriverVaultStatus = {
  userId: string;
  mode: 'managed' | 'legacy-pin';
};

const DATABASE_NAME = 'global-express-driver-vault';
const DATABASE_VERSION = 1;
const METADATA_STORE = 'metadata';
const RECORD_STORE = 'records';
const OFFLINE_AUTH_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_QUEUED_ACTIONS = 30;
const MAX_QUEUED_BYTES = 30_000_000;
const PBKDF2_ITERATIONS = 310_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
let unlockedKey: CryptoKey | null = null;
let unlockedUserId: string | null = null;

function openVault(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(METADATA_STORE)) {
        database.createObjectStore(METADATA_STORE, { keyPath: 'key' });
      }
      if (!database.objectStoreNames.contains(RECORD_STORE)) {
        database.createObjectStore(RECORD_STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Unable to open the offline driver vault'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Unable to access offline driver data'));
  });
}

async function readMetadata(database: IDBDatabase): Promise<VaultMetadata | undefined> {
  const transaction = database.transaction(METADATA_STORE, 'readonly');
  return requestResult(transaction.objectStore(METADATA_STORE).get('metadata')) as Promise<VaultMetadata | undefined>;
}

async function saveMetadata(database: IDBDatabase, metadata: VaultMetadata): Promise<void> {
  const transaction = database.transaction(METADATA_STORE, 'readwrite');
  transaction.objectStore(METADATA_STORE).put(metadata);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(new Error('Unable to update offline driver settings'));
    transaction.onabort = () => reject(new Error('Unable to update offline driver settings'));
  });
}

async function deriveKey(pin: string, salt: ArrayBuffer): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptRecord(key: CryptoKey, recordKey: string, value: unknown): Promise<EncryptedRecord> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(value)),
  );
  return { key: recordKey, iv: iv.buffer, ciphertext };
}

async function decryptRecord<T>(key: CryptoKey, record: EncryptedRecord): Promise<T> {
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: new Uint8Array(record.iv) },
    key,
    record.ciphertext,
  );
  return JSON.parse(decoder.decode(plaintext)) as T;
}

async function saveEncryptedRecord(key: CryptoKey, recordKey: string, value: unknown): Promise<void> {
  const database = await openVault();
  try {
    const encrypted = await encryptRecord(key, recordKey, value);
    const transaction = database.transaction(RECORD_STORE, 'readwrite');
    transaction.objectStore(RECORD_STORE).put(encrypted);
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Unable to save offline driver data'));
      transaction.onabort = () => reject(new Error('Unable to save offline driver data'));
    });
  } finally {
    database.close();
  }
}

async function readEncryptedRecord<T>(key: CryptoKey, recordKey: string): Promise<T | null> {
  const database = await openVault();
  try {
    const transaction = database.transaction(RECORD_STORE, 'readonly');
    const record = await requestResult(transaction.objectStore(RECORD_STORE).get(recordKey)) as EncryptedRecord | undefined;
    return record ? await decryptRecord<T>(key, record) : null;
  } finally {
    database.close();
  }
}

function requireUnlockedKey(userId?: string): CryptoKey {
  if (!unlockedKey || (userId && unlockedUserId !== userId)) {
    throw new Error('Unlock offline driver access to continue');
  }
  return unlockedKey;
}

export async function isDriverVaultInitialized(userId?: string): Promise<boolean> {
  const database = await openVault();
  try {
    const metadata = await readMetadata(database);
    return Boolean(metadata && (!userId || metadata.userId === userId));
  } finally {
    database.close();
  }
}

export async function getDriverVaultStatus(): Promise<DriverVaultStatus | null> {
  const database = await openVault();
  try {
    const metadata = await readMetadata(database);
    if (!metadata) return null;
    return {
      userId: metadata.userId,
      mode: metadata.deviceKey ? 'managed' : 'legacy-pin',
    };
  } finally {
    database.close();
  }
}

export function isDriverVaultUnlocked(userId?: string): boolean {
  return Boolean(unlockedKey && (!userId || unlockedUserId === userId));
}

async function createManagedKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function initializeManagedDriverVault(userId: string): Promise<void> {
  if (!userId) throw new Error('A signed-in driver account is required');
  const database = await openVault();
  try {
    const existing = await readMetadata(database);
    if (existing && existing.userId !== userId) {
      throw new Error('This device still contains another driver’s offline data. The previous driver must sync and end their session before handoff.');
    }
    if (existing) {
      throw new Error(existing.deviceKey
        ? 'This device already has a managed offline vault.'
        : 'Enter the existing PIN once to migrate this offline vault safely.');
    }
    const key = await createManagedKey();
    const lastOnlineAt = Date.now();
    const verifier = await encryptRecord(key, 'verifier', { version: 1, userId, lastOnlineAt });
    await saveMetadata(database, {
      key: 'metadata',
      userId,
      mode: 'managed',
      deviceKey: key,
      verifier,
      lastOnlineAt,
    });
    unlockedKey = key;
    unlockedUserId = userId;
  } finally {
    database.close();
  }
}

async function migrateLegacyVault(
  database: IDBDatabase,
  metadata: VaultMetadata,
  legacyKey: CryptoKey,
  userId: string,
): Promise<CryptoKey> {
  const recordsTransaction = database.transaction(RECORD_STORE, 'readonly');
  const records = await requestResult(recordsTransaction.objectStore(RECORD_STORE).getAll()) as EncryptedRecord[];
  const decodedRecords = await Promise.all(records.map(async (record) => ({
    key: record.key,
    value: await decryptRecord<unknown>(legacyKey, record),
  })));

  const deviceKey = await createManagedKey();
  const migratedRecords = await Promise.all(decodedRecords.map(({ key, value }) => encryptRecord(deviceKey, key, value)));
  const lastOnlineAt = Date.now();
  const verifier = await encryptRecord(deviceKey, 'verifier', { version: 1, userId, lastOnlineAt });

  // Replace all encrypted records and metadata in one IndexedDB transaction.
  // If any write fails, the old PIN-protected vault remains intact.
  const transaction = database.transaction([METADATA_STORE, RECORD_STORE], 'readwrite');
  const recordsStore = transaction.objectStore(RECORD_STORE);
  migratedRecords.forEach((record) => recordsStore.put(record));
  transaction.objectStore(METADATA_STORE).put({
    ...metadata,
    mode: 'managed',
    deviceKey,
    salt: undefined,
    verifier,
    lastOnlineAt,
  } satisfies VaultMetadata);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(new Error('Unable to migrate this device’s offline vault'));
    transaction.onabort = () => reject(new Error('Unable to migrate this device’s offline vault'));
  });
  return deviceKey;
}

export async function unlockManagedDriverVault(
  userId: string,
  allowExpiredAfterOnlineValidation = false,
): Promise<boolean> {
  const database = await openVault();
  try {
    const metadata = await readMetadata(database);
    if (!metadata || metadata.userId !== userId || !metadata.deviceKey) return false;
    const verifier = await decryptRecord<{ version: number; userId: string; lastOnlineAt: number }>(metadata.deviceKey, metadata.verifier);
    const age = Date.now() - verifier.lastOnlineAt;
    if (verifier.version !== 1 || verifier.userId !== userId || !Number.isFinite(verifier.lastOnlineAt)
      || (!allowExpiredAfterOnlineValidation && (age < -5 * 60_000 || age > OFFLINE_AUTH_MAX_AGE_MS))) return false;
    unlockedKey = metadata.deviceKey;
    unlockedUserId = userId;
    return true;
  } catch {
    return false;
  } finally {
    database.close();
  }
}

export async function unlockDriverVault(pin: string, userId: string, allowExpiredAfterOnlineValidation = false): Promise<boolean> {
  const database = await openVault();
  try {
    const metadata = await readMetadata(database);
    if (!metadata || metadata.userId !== userId || metadata.deviceKey || !metadata.salt) return false;
    const key = await deriveKey(pin, metadata.salt);
    const verifier = await decryptRecord<{ version: number; userId: string; lastOnlineAt: number }>(key, metadata.verifier);
    const age = Date.now() - verifier.lastOnlineAt;
    if (verifier.version !== 1 || verifier.userId !== userId || !Number.isFinite(verifier.lastOnlineAt)
      || (!allowExpiredAfterOnlineValidation && (age < -5 * 60_000 || age > OFFLINE_AUTH_MAX_AGE_MS))) return false;
    const managedKey = await migrateLegacyVault(database, metadata, key, userId);
    unlockedKey = managedKey;
    unlockedUserId = userId;
    return true;
  } catch {
    return false;
  } finally {
    database.close();
  }
}

export async function isDriverVaultWithinOfflineWindow(userId: string): Promise<boolean> {
  if (!isDriverVaultUnlocked(userId)) return false;
  const key = requireUnlockedKey(userId);
  const database = await openVault();
  try {
    const metadata = await readMetadata(database);
    if (!metadata || metadata.userId !== userId) return false;
    const verifier = await decryptRecord<{ version: number; userId: string; lastOnlineAt: number }>(key, metadata.verifier);
    const age = Date.now() - verifier.lastOnlineAt;
    return verifier.version === 1 && verifier.userId === userId && Number.isFinite(verifier.lastOnlineAt)
      && age >= -5 * 60_000 && age <= OFFLINE_AUTH_MAX_AGE_MS;
  } catch {
    return false;
  } finally {
    database.close();
  }
}

export async function markDriverVaultOnline(userId: string): Promise<void> {
  if (!isDriverVaultUnlocked(userId)) return;
  const key = requireUnlockedKey(userId);
  const lastOnlineAt = Date.now();
  const database = await openVault();
  try {
    const metadata = await readMetadata(database);
    if (metadata?.userId === userId) {
      const verifier = await encryptRecord(key, 'verifier', { version: 1, userId, lastOnlineAt });
      await saveMetadata(database, { ...metadata, lastOnlineAt, verifier });
    }
  } finally {
    database.close();
  }
}

export async function cacheDriverWorkspace<T>(workspace: T, userId: string): Promise<void> {
  await saveEncryptedRecord(requireUnlockedKey(userId), 'workspace', workspace);
}

export async function getCachedDriverWorkspace<T>(userId: string): Promise<T | null> {
  return readEncryptedRecord<T>(requireUnlockedKey(userId), 'workspace');
}

export async function enqueueDriverAction(action: DriverOfflineAction, userId: string): Promise<void> {
  const key = requireUnlockedKey(userId);
  const existing = (await readEncryptedRecord<DriverOfflineAction[]>(key, 'queue')) ?? [];
  if (existing.some((queued) => queued.id === action.id)) return;
  const next = [...existing, action];
  const queueSize = encoder.encode(JSON.stringify(next)).byteLength;
  if (next.length > MAX_QUEUED_ACTIONS || queueSize > MAX_QUEUED_BYTES) {
    throw new Error('Offline queue is full. Connect and sync before adding more updates.');
  }
  await saveEncryptedRecord(key, 'queue', next);
}

export async function getPendingDriverActions(userId: string): Promise<DriverOfflineAction[]> {
  return (await readEncryptedRecord<DriverOfflineAction[]>(requireUnlockedKey(userId), 'queue')) ?? [];
}

export async function removeSyncedDriverAction(actionId: string, userId: string): Promise<void> {
  const key = requireUnlockedKey(userId);
  const existing = (await readEncryptedRecord<DriverOfflineAction[]>(key, 'queue')) ?? [];
  const remaining = existing.filter((action) => action.id !== actionId);
  if (remaining.length) {
    await saveEncryptedRecord(key, 'queue', remaining);
    return;
  }
  const database = await openVault();
  try {
    const transaction = database.transaction(RECORD_STORE, 'readwrite');
    transaction.objectStore(RECORD_STORE).delete('queue');
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(new Error('Unable to remove synced proof files'));
      transaction.onabort = () => reject(new Error('Unable to remove synced proof files'));
    });
  } finally {
    database.close();
  }
}

export function lockDriverVault(): void {
  unlockedKey = null;
  unlockedUserId = null;
}

export async function clearDriverVault(): Promise<void> {
  lockDriverVault();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DATABASE_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(new Error('Unable to clear offline driver data'));
    request.onblocked = () => reject(new Error('Close other Global Express tabs before clearing offline data'));
  });
}

export async function clearDriverVaultForHandoff(userId: string): Promise<void> {
  requireUnlockedKey(userId);
  const pending = await getPendingDriverActions(userId);
  if (pending.length) {
    throw new Error('Sync all queued updates and proof files before handing off this device.');
  }
  await clearDriverVault();
}
