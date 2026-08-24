import { PutObjectCommand, DeleteObjectCommand, GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { readObjectStorage, type ObjectStorageConfig } from "./object-storage";

let cached: { key: string; client: S3Client } | null = null;

function cacheKey(cfg: ObjectStorageConfig) {
  return [cfg.bucket, cfg.region, cfg.endpoint ?? "", cfg.accessKey].join("|");
}

function clientOf(cfg: ObjectStorageConfig) {
  const key = cacheKey(cfg);
  if (cached?.key === key) return cached.client;
  const client = new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint,
    forcePathStyle: cfg.forcePathStyle,
    credentials: { accessKeyId: cfg.accessKey, secretAccessKey: cfg.secretKey },
  });
  cached = { key, client };
  return client;
}

export function objectStorageConfig() {
  return readObjectStorage();
}

export async function putObject(cfg: ObjectStorageConfig, key: string, body: Buffer, mime: string) {
  await clientOf(cfg).send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      Body: body,
      ContentType: mime,
      ...(cfg.acl ? { ACL: cfg.acl as "public-read" | "private" } : {}),
    }),
  );
}

export async function deleteObject(cfg: ObjectStorageConfig, key: string) {
  await clientOf(cfg).send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }));
}

export async function signedGetUrl(cfg: ObjectStorageConfig, key: string, expiresSec = 3600) {
  return getSignedUrl(clientOf(cfg), new GetObjectCommand({ Bucket: cfg.bucket, Key: key }), {
    expiresIn: expiresSec,
  });
}
