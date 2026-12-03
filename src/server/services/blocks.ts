import { MembershipRole, Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import { db } from "@/lib/db";
import { extractLinkedPageIds } from "@/lib/backlinks";
import {
  buildDocumentFromStoredBlocks,
  CURRENT_DOC_SCHEMA_VERSION,
  isStoredBlockEnvelope,
  type TipTapDocument,
  type VersionedPageDocument,
} from "@/lib/editor-schema";
import { compareFractionalPositions } from "@/lib/page-tree";
import { BadRequestError, NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";
import { isAllowedAvatarMime, uploadPageAssetToS3 } from "@/server/s3";
import { indexPageForSearch } from "@/server/services/search";

const MAX_ASSET_BYTES = 10 * 1024 * 1024;

export async function loadPageContent(
  workspaceId: string,
  pageId: string
): Promise<VersionedPageDocument> {
  await requireMember(workspaceId, MembershipRole.guest);

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId },
    select: { id: true },
  });
  if (!page) {
    throw new NotFoundError("Page not found");
  }

  const rows = await db.block.findMany({
    where: { pageId, parentBlockId: null },
    select: { id: true, type: true, content: true, position: true },
  });

  const sorted = [...rows].sort((a, b) => compareFractionalPositions(a.position, b.position));
  return buildDocumentFromStoredBlocks(sorted);
}

export async function savePageContent(
  workspaceId: string,
  pageId: string,
  input: { schemaVersion: typeof CURRENT_DOC_SCHEMA_VERSION; doc: TipTapDocument }
): Promise<{ savedAt: string; schemaVersion: number; blockCount: number }> {
  await requireMember(workspaceId, MembershipRole.member);

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId, isArchived: false },
    select: { id: true },
  });
  if (!page) {
    throw new NotFoundError("Page not found");
  }

  const nodes = input.doc.content;
  const rowsToInsert: Array<{
    pageId: string;
    parentBlockId: null;
    type: string;
    content: Prisma.InputJsonValue;
    position: string;
  }> = [];

  let prevPos: string | null = null;
  for (const node of nodes) {
    const position = generateKeyBetween(prevPos, null);
    prevPos = position;
    rowsToInsert.push({
      pageId,
      parentBlockId: null,
      type: node.type,
      content: {
        schemaVersion: input.schemaVersion,
        node,
      } as unknown as Prisma.InputJsonValue,
      position,
    });
  }

  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.block.deleteMany({ where: { pageId } });
    if (rowsToInsert.length > 0) {
      await tx.block.createMany({ data: rowsToInsert });
    }
    await tx.page.update({
      where: { id: pageId },
      data: { updatedAt: now },
    });
  });

  await indexPageForSearch(pageId);

  return {
    savedAt: now.toISOString(),
    schemaVersion: input.schemaVersion,
    blockCount: rowsToInsert.length,
  };
}

export async function uploadPageAsset(
  workspaceId: string,
  pageId: string,
  file: { buffer: Buffer; mimeType: string; size: number }
): Promise<{ url: string; fileId: string }> {
  const actor = await requireMember(workspaceId, MembershipRole.member);

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId },
    select: { id: true },
  });
  if (!page) {
    throw new NotFoundError("Page not found");
  }

  if (!isAllowedAvatarMime(file.mimeType)) {
    throw new BadRequestError("Unsupported image format. Use PNG, JPEG, WebP, or GIF.");
  }
  if (file.size > MAX_ASSET_BYTES) {
    throw new BadRequestError("Image must be 10 MB or smaller.");
  }

  const storageKey = await uploadPageAssetToS3(workspaceId, pageId, file.buffer, file.mimeType);
  const record = await db.file.create({
    data: {
      workspaceId,
      pageId,
      storageKey,
      mime: file.mimeType,
      size: BigInt(file.size),
      uploadedBy: actor.userId,
    },
    select: { id: true },
  });

  return {
    url: `/api/files/${storageKey}`,
    fileId: record.id,
  };
}

function isPrivateHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(lower)) {
    return true;
  }
  return false;
}

export async function resolveBookmarkMetadata(
  workspaceId: string,
  pageId: string,
  rawUrl: string
): Promise<{ url: string; title: string; description: string }> {
  await requireMember(workspaceId, MembershipRole.member);

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId },
    select: { id: true },
  });
  if (!page) {
    throw new NotFoundError("Page not found");
  }

  const parsedUrl = new URL(rawUrl);
  const fallbackTitle = parsedUrl.hostname;
  if (isPrivateHostname(parsedUrl.hostname)) {
    return { url: rawUrl, title: fallbackTitle, description: "" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(rawUrl, {
      signal: controller.signal,
      headers: { "User-Agent": "NotionClone-BookmarkBot/1.0" },
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { url: rawUrl, title: fallbackTitle, description: "" };
    }
    const html = (await res.text()).slice(0, 64_000);
    const titleMatch = /<title[^>]*>([^<]+)<\/title>/i.exec(html);
    const descMatch =
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i.exec(html) ??
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i.exec(html);

    return {
      url: rawUrl,
      title: titleMatch?.[1]?.trim() || fallbackTitle,
      description: descMatch?.[1]?.trim() || "",
    };
  } catch {
    return { url: rawUrl, title: fallbackTitle, description: "" };
  }
}

export interface BacklinkItem {
  pageId: string;
  title: string;
  icon: string | null;
}

export async function getPageBacklinks(
  workspaceId: string,
  targetPageId: string
): Promise<BacklinkItem[]> {
  await requireMember(workspaceId, MembershipRole.guest);

  const blocks = await db.block.findMany({
    where: {
      page: {
        workspaceId,
        isArchived: false,
        id: { not: targetPageId },
      },
    },
    select: {
      content: true,
      page: {
        select: {
          id: true,
          title: true,
          icon: true,
        },
      },
    },
  });

  const seen = new Map<string, BacklinkItem>();
  for (const row of blocks) {
    if (seen.has(row.page.id)) continue;
    const node = isStoredBlockEnvelope(row.content) ? row.content.node : null;
    if (!node) continue;
    const linkedIds = extractLinkedPageIds(node);
    if (linkedIds.includes(targetPageId)) {
      seen.set(row.page.id, {
        pageId: row.page.id,
        title: row.page.title,
        icon: row.page.icon,
      });
    }
  }

  return Array.from(seen.values());
}
