import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export class R2StorageNotConfiguredError extends Error {
  constructor() {
    super("Private file storage is not configured");
    this.name = "R2StorageNotConfiguredError";
  }
}

export class R2ObjectNotFoundError extends Error {
  constructor() {
    super("Stored file was not found");
    this.name = "R2ObjectNotFoundError";
  }
}

type R2Configuration = {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

let cachedClient: { config: R2Configuration; client: S3Client } | undefined;

function getConfiguration(): R2Configuration {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID?.trim();
  const bucket = process.env.CLOUDFLARE_R2_BUCKET?.trim();
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) {
    throw new R2StorageNotConfiguredError();
  }
  if (!/^[a-f0-9]{32}$/i.test(accountId)
    || !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucket)
    || accessKeyId.length > 256
    || secretAccessKey.length > 512) {
    throw new R2StorageNotConfiguredError();
  }
  return { accountId, bucket, accessKeyId, secretAccessKey };
}

function getClient(config: R2Configuration): S3Client {
  if (cachedClient
    && cachedClient.config.accountId === config.accountId
    && cachedClient.config.bucket === config.bucket
    && cachedClient.config.accessKeyId === config.accessKeyId
    && cachedClient.config.secretAccessKey === config.secretAccessKey) {
    return cachedClient.client;
  }
  cachedClient?.client.destroy();
  const client = new S3Client({
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    region: "auto",
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  cachedClient = { config, client };
  return client;
}

function validateObjectKey(key: string): void {
  if (key.length < 1 || key.length > 512 || key.startsWith("/") || key.includes("\\")
    || key.split("/").some((part) => !part || part === "." || part === "..")
    || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(key)) {
    throw new Error("Invalid private storage object key");
  }
}

export function isR2StorageConfigured(): boolean {
  try {
    getConfiguration();
    return true;
  } catch {
    return false;
  }
}

export async function putPrivateR2Object(
  key: string,
  bytes: Buffer,
  contentType: string,
): Promise<void> {
  validateObjectKey(key);
  const config = getConfiguration();
  await getClient(config).send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: bytes,
    ContentLength: bytes.byteLength,
    ContentType: contentType,
  }));
}

export async function getPrivateR2Object(key: string): Promise<Buffer | null> {
  validateObjectKey(key);
  const config = getConfiguration();
  try {
    const response = await getClient(config).send(new GetObjectCommand({
      Bucket: config.bucket,
      Key: key,
    }));
    if (!response.Body) return null;
    return Buffer.from(await response.Body.transformToByteArray());
  } catch (error) {
    if (error instanceof Error && ["NoSuchKey", "NotFound"].includes(error.name)) return null;
    throw error;
  }
}

export async function deletePrivateR2Object(key: string): Promise<void> {
  validateObjectKey(key);
  const config = getConfiguration();
  await getClient(config).send(new DeleteObjectCommand({
    Bucket: config.bucket,
    Key: key,
  }));
}

export async function privateR2ObjectExists(key: string): Promise<boolean> {
  validateObjectKey(key);
  const config = getConfiguration();
  try {
    await getClient(config).send(new HeadObjectCommand({
      Bucket: config.bucket,
      Key: key,
    }));
    return true;
  } catch (error) {
    if (error instanceof Error && ["NoSuchKey", "NotFound"].includes(error.name)) return false;
    throw error;
  }
}

export async function verifyPrivateR2Bucket(): Promise<void> {
  const config = getConfiguration();
  await getClient(config).send(new HeadBucketCommand({ Bucket: config.bucket }));
}
