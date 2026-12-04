import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const S3_BUCKET = process.env.S3_BUCKET ?? "notion-clone";
const S3_ENDPOINT = process.env.S3_ENDPOINT ?? "http://localhost:9000";
const S3_REGION = process.env.S3_REGION ?? "us-east-1";
const LOCAL_UPLOADS_DIR = path.join(process.cwd(), ".uploads");

function createS3Client(): S3Client {
  return new S3Client({
    region: S3_REGION,
    endpoint: S3_ENDPOINT,
    forcePathStyle: true,
    requestHandler: {
      requestTimeout: 1500,
    },
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? "minioadmin",
      secretAccessKey: process.env.S3_SECRET_KEY ?? "minioadmin",
    },
  });
}

const s3Client = createS3Client();

async function ensureBucketExists(): Promise<void> {
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
  } catch {
    await s3Client.send(new CreateBucketCommand({ Bucket: S3_BUCKET }));
  }
}

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

export function isAllowedAvatarMime(mime: string): boolean {
  return mime in MIME_TO_EXT;
}

async function putObjectWithDevFallback(
  key: string,
  buffer: Buffer,
  mimeType: string
): Promise<void> {
  try {
    await ensureBucketExists();
    await s3Client.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      })
    );
  } catch (err) {
    if (process.env.NODE_ENV === "production") {
      throw err;
    }
    const targetPath = path.join(LOCAL_UPLOADS_DIR, key);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);
  }
}

export async function uploadAvatarToS3(
  userId: string,
  buffer: Buffer,
  mimeType: string
): Promise<string> {
  const ext = MIME_TO_EXT[mimeType] ?? "png";
  const key = `avatars/${userId}/${crypto.randomUUID()}.${ext}`;
  await putObjectWithDevFallback(key, buffer, mimeType);
  return key;
}

export async function uploadPageCoverToS3(
  workspaceId: string,
  pageId: string,
  buffer: Buffer,
  mimeType: string
): Promise<string> {
  const ext = MIME_TO_EXT[mimeType] ?? "png";
  const key = `covers/${workspaceId}/${pageId}/${crypto.randomUUID()}.${ext}`;
  await putObjectWithDevFallback(key, buffer, mimeType);
  return key;
}

export async function uploadPageAssetToS3(
  workspaceId: string,
  pageId: string,
  buffer: Buffer,
  mimeType: string
): Promise<string> {
  const ext = MIME_TO_EXT[mimeType] ?? "png";
  const key = `assets/${workspaceId}/${pageId}/${crypto.randomUUID()}.${ext}`;
  await putObjectWithDevFallback(key, buffer, mimeType);
  return key;
}

export async function uploadTransferArtifactToS3(
  workspaceId: string,
  jobId: string,
  fileName: string,
  buffer: Buffer,
  mimeType: string
): Promise<string> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `transfers/${workspaceId}/${jobId}/${safeName}`;
  await putObjectWithDevFallback(key, buffer, mimeType);
  return key;
}

export async function getObjectFromS3(key: string): Promise<{
  body: Uint8Array;
  contentType: string;
} | null> {
  try {
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
      })
    );
    if (!response.Body) {
      return null;
    }
    const body = await response.Body.transformToByteArray();
    return {
      body,
      contentType: response.ContentType ?? "application/octet-stream",
    };
  } catch {
    if (process.env.NODE_ENV === "production") {
      return null;
    }
    try {
      const resolved = path.resolve(LOCAL_UPLOADS_DIR, key);
      if (!resolved.startsWith(LOCAL_UPLOADS_DIR + path.sep)) {
        return null;
      }
      const data = await fs.readFile(resolved);
      const ext = path.extname(resolved).slice(1).toLowerCase();
      return {
        body: new Uint8Array(data),
        contentType: EXT_TO_MIME[ext] ?? "application/octet-stream",
      };
    } catch {
      return null;
    }
  }
}
