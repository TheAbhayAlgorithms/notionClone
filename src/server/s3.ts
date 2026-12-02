import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import crypto from "node:crypto";

const S3_BUCKET = process.env.S3_BUCKET ?? "notion-clone";
const S3_ENDPOINT = process.env.S3_ENDPOINT ?? "http://localhost:9000";
const S3_REGION = process.env.S3_REGION ?? "us-east-1";

function createS3Client(): S3Client {
  return new S3Client({
    region: S3_REGION,
    endpoint: S3_ENDPOINT,
    forcePathStyle: true,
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

export function isAllowedAvatarMime(mime: string): boolean {
  return mime in MIME_TO_EXT;
}

export async function uploadAvatarToS3(
  userId: string,
  buffer: Buffer,
  mimeType: string
): Promise<string> {
  const ext = MIME_TO_EXT[mimeType] ?? "png";
  const key = `avatars/${userId}/${crypto.randomUUID()}.${ext}`;

  await ensureBucketExists();
  await s3Client.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    })
  );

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

  await ensureBucketExists();
  await s3Client.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    })
  );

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
    return null;
  }
}
