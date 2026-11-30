import { db } from "@/lib/db";
import { BadRequestError } from "@/server/errors";
import { isAllowedAvatarMime, uploadAvatarToS3 } from "@/server/s3";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export async function updateUserProfile(
  userId: string,
  input: { name: string }
): Promise<{ id: string; name: string | null; avatarUrl: string | null }> {
  return db.user.update({
    where: { id: userId },
    data: { name: input.name },
    select: { id: true, name: true, avatarUrl: true },
  });
}

export async function updateUserAvatar(
  userId: string,
  file: { buffer: Buffer; mimeType: string; size: number }
): Promise<{ avatarUrl: string }> {
  if (!isAllowedAvatarMime(file.mimeType)) {
    throw new BadRequestError("Unsupported image format. Use PNG, JPEG, WebP, or GIF.");
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new BadRequestError("Avatar must be 2 MB or smaller.");
  }

  const key = await uploadAvatarToS3(userId, file.buffer, file.mimeType);
  const avatarUrl = `/api/files/${key}`;

  await db.user.update({
    where: { id: userId },
    data: { avatarUrl },
  });

  return { avatarUrl };
}
