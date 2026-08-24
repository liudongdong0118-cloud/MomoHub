/** S3 兼容对象存储（AWS / 腾讯云 COS / 阿里云 OSS / MinIO / R2）。配齐则走云盘，否则本地文件。 */

export type ObjectStorageConfig = {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKey: string;
  secretKey: string;
  publicUrl?: string;
  forcePathStyle: boolean;
  prefix: string;
  acl?: string;
};

function env(bag: NodeJS.Dict<string>, ...keys: string[]) {
  for (const key of keys) {
    const value = (bag[key] ?? "").trim();
    if (value) return value;
  }
  return "";
}

function truthy(raw: string) {
  return ["1", "true", "yes", "on"].includes(raw.toLowerCase());
}

function defaultEndpoint(kind: "s3" | "cos" | "oss", region: string) {
  if (!region) return "";
  if (kind === "cos") return `https://cos.${region}.myqcloud.com`;
  if (kind === "oss") return `https://oss-${region}.aliyuncs.com`;
  return "";
}

/** 读环境变量。未配 bucket+密钥则返回 null，调用方应落本地盘。 */
export function readObjectStorage(bag: NodeJS.Dict<string> = process.env): ObjectStorageConfig | null {
  const bucket = env(bag, "S3_BUCKET", "COS_BUCKET", "OSS_BUCKET");
  const accessKey = env(bag, "S3_ACCESS_KEY", "S3_ACCESS_KEY_ID", "COS_SECRET_ID", "OSS_ACCESS_KEY_ID");
  const secretKey = env(bag, "S3_SECRET_KEY", "S3_SECRET_ACCESS_KEY", "COS_SECRET_KEY", "OSS_ACCESS_KEY_SECRET");
  if (!bucket || !accessKey || !secretKey) return null;

  const region = env(bag, "S3_REGION", "COS_REGION", "OSS_REGION") || "us-east-1";
  const kind: "s3" | "cos" | "oss" =
    bag.COS_BUCKET || bag.COS_SECRET_ID ? "cos" : bag.OSS_BUCKET || bag.OSS_ACCESS_KEY_ID ? "oss" : "s3";
  const endpoint = env(bag, "S3_ENDPOINT", "COS_ENDPOINT", "OSS_ENDPOINT") || defaultEndpoint(kind, region);
  const publicUrl = env(bag, "S3_PUBLIC_URL", "COS_PUBLIC_URL", "OSS_PUBLIC_URL").replace(/\/+$/, "");
  const prefixRaw = env(bag, "S3_PREFIX", "COS_PREFIX", "OSS_PREFIX") || "miaomiao/";
  const prefix = prefixRaw.endsWith("/") ? prefixRaw : `${prefixRaw}/`;
  const acl = env(bag, "S3_ACL") || undefined;
  const forcePathStyle =
    bag.S3_FORCE_PATH_STYLE != null
      ? truthy(String(bag.S3_FORCE_PATH_STYLE))
      : /localhost|127\.0\.0\.1/i.test(endpoint);

  return {
    bucket,
    region,
    endpoint: endpoint || undefined,
    accessKey,
    secretKey,
    publicUrl: publicUrl || undefined,
    forcePathStyle,
    prefix,
    acl,
  };
}

export function objectKeyFor(id: string, ext: string, cfg: ObjectStorageConfig) {
  const cleanExt = ext.startsWith(".") ? ext : `.${ext}`;
  return `${cfg.prefix}${id}${cleanExt}`.replace(/^\/+/, "");
}

export function publicObjectUrl(key: string, cfg: ObjectStorageConfig) {
  if (!cfg.publicUrl) return "";
  return `${cfg.publicUrl}/${key.replace(/^\/+/, "")}`;
}
