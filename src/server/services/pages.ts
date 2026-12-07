import { MembershipRole, PageKind } from "@prisma/client";
import { db } from "@/lib/db";
import {
  buildBreadcrumbs,
  collectDescendantIds,
  compareFractionalPositions,
  computeAppendPosition,
  computeMovePosition,
  wouldCreateCycle,
  type BreadcrumbNode,
} from "@/lib/page-tree";
import { BadRequestError, NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";
import { notifyDatabaseChanged } from "@/server/realtime/db-pubsub";
import { isAllowedAvatarMime, uploadPageCoverToS3 } from "@/server/s3";
import { indexPageForSearch } from "@/server/services/search";
import { emitWebhookEvent } from "@/server/services/webhooks";

const MAX_COVER_BYTES = 5 * 1024 * 1024;

export interface PageTreeNode {
  id: string;
  workspaceId: string;
  parentId: string | null;
  title: string;
  icon: string | null;
  position: string;
  hasChildren: boolean;
  isFavorite: boolean;
  updatedAt: string;
}

export interface PageDetail {
  id: string;
  workspaceId: string;
  parentId: string | null;
  databaseId: string | null;
  kind: PageKind;
  title: string;
  icon: string | null;
  coverUrl: string | null;
  position: string;
  isArchived: boolean;
  isFavorite: boolean;
  breadcrumbs: BreadcrumbNode[];
  updatedAt: string;
}

export interface TrashPageItem {
  id: string;
  title: string;
  icon: string | null;
  parentId: string | null;
  databaseId: string | null;
  databaseTitle: string | null;
  archivedAt: string | null;
}

export async function listChildren(
  workspaceId: string,
  parentId: string | null
): Promise<PageTreeNode[]> {
  const actor = await requireMember(workspaceId, MembershipRole.guest);

  const pages = await db.page.findMany({
    where: {
      workspaceId,
      parentId,
      databaseId: null,
      isArchived: false,
    },
    select: {
      id: true,
      workspaceId: true,
      parentId: true,
      title: true,
      icon: true,
      position: true,
      updatedAt: true,
      children: {
        where: { isArchived: false, kind: PageKind.page },
        select: { id: true },
        take: 1,
      },
      favorites: {
        where: { userId: actor.userId },
        select: { pageId: true },
        take: 1,
      },
    },
  });

  return pages
    .sort((a, b) => compareFractionalPositions(a.position, b.position))
    .map((p) => ({
      id: p.id,
      workspaceId: p.workspaceId,
      parentId: p.parentId,
      title: p.title,
      icon: p.icon,
      position: p.position,
      hasChildren: p.children.length > 0,
      isFavorite: p.favorites.length > 0,
      updatedAt: p.updatedAt.toISOString(),
    }));
}

export async function listFavorites(workspaceId: string): Promise<PageTreeNode[]> {
  const actor = await requireMember(workspaceId, MembershipRole.guest);

  const favorites = await db.pageFavorite.findMany({
    where: {
      userId: actor.userId,
      page: {
        workspaceId,
        databaseId: null,
        isArchived: false,
      },
    },
    include: {
      page: {
        select: {
          id: true,
          workspaceId: true,
          parentId: true,
          title: true,
          icon: true,
          position: true,
          updatedAt: true,
          children: {
            where: { isArchived: false, kind: PageKind.page },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return favorites.map((f) => ({
    id: f.page.id,
    workspaceId: f.page.workspaceId,
    parentId: f.page.parentId,
    title: f.page.title,
    icon: f.page.icon,
    position: f.page.position,
    hasChildren: f.page.children.length > 0,
    isFavorite: true,
    updatedAt: f.page.updatedAt.toISOString(),
  }));
}

export async function listRecentPages(workspaceId: string, limit = 5): Promise<PageTreeNode[]> {
  const actor = await requireMember(workspaceId, MembershipRole.guest);

  const pages = await db.page.findMany({
    where: {
      workspaceId,
      databaseId: null,
      isArchived: false,
    },
    select: {
      id: true,
      workspaceId: true,
      parentId: true,
      title: true,
      icon: true,
      position: true,
      updatedAt: true,
      children: {
        where: { isArchived: false, kind: PageKind.page },
        select: { id: true },
        take: 1,
      },
      favorites: {
        where: { userId: actor.userId },
        select: { pageId: true },
        take: 1,
      },
    },
    orderBy: { updatedAt: "desc" },
    take: limit,
  });

  return pages.map((p) => ({
    id: p.id,
    workspaceId: p.workspaceId,
    parentId: p.parentId,
    title: p.title,
    icon: p.icon,
    position: p.position,
    hasChildren: p.children.length > 0,
    isFavorite: p.favorites.length > 0,
    updatedAt: p.updatedAt.toISOString(),
  }));
}

export async function listTrash(workspaceId: string): Promise<TrashPageItem[]> {
  await requireMember(workspaceId, MembershipRole.guest);

  const pages = await db.page.findMany({
    where: {
      workspaceId,
      isArchived: true,
    },
    select: {
      id: true,
      title: true,
      icon: true,
      parentId: true,
      databaseId: true,
      database: {
        select: { title: true },
      },
      archivedAt: true,
    },
    orderBy: { archivedAt: "desc" },
  });

  return pages.map((p) => ({
    id: p.id,
    title: p.title,
    icon: p.icon,
    parentId: p.parentId,
    databaseId: p.databaseId,
    databaseTitle: p.database?.title ?? null,
    archivedAt: p.archivedAt ? p.archivedAt.toISOString() : null,
  }));
}

export async function createPage(
  workspaceId: string,
  input: { parentId?: string | null; title?: string; icon?: string | null }
): Promise<PageTreeNode> {
  const actor = await requireMember(workspaceId, MembershipRole.member);
  const parentId = input.parentId ?? null;

  if (parentId) {
    const parent = await db.page.findFirst({
      where: { id: parentId, workspaceId, isArchived: false },
      select: { id: true },
    });
    if (!parent) {
      throw new NotFoundError("Parent page not found");
    }
  }

  const siblings = await db.page.findMany({
    where: { workspaceId, parentId, isArchived: false },
    select: { position: true },
  });

  const position = computeAppendPosition(siblings);

  const created = await db.page.create({
    data: {
      workspaceId,
      parentId,
      kind: PageKind.page,
      title: input.title ?? "Untitled",
      icon: input.icon ?? null,
      position,
      createdBy: actor.userId,
    },
    select: {
      id: true,
      workspaceId: true,
      parentId: true,
      title: true,
      icon: true,
      position: true,
      updatedAt: true,
    },
  });

  await indexPageForSearch(created.id);
  void emitWebhookEvent(workspaceId, "page.created", {
    pageId: created.id,
    title: created.title,
  });

  return {
    ...created,
    hasChildren: false,
    isFavorite: false,
    updatedAt: created.updatedAt.toISOString(),
  };
}

export async function getPage(workspaceId: string, pageId: string): Promise<PageDetail> {
  const actor = await requireMember(workspaceId, MembershipRole.guest);

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId },
    select: {
      id: true,
      workspaceId: true,
      parentId: true,
      databaseId: true,
      kind: true,
      title: true,
      icon: true,
      coverUrl: true,
      position: true,
      isArchived: true,
      updatedAt: true,
      favorites: {
        where: { userId: actor.userId },
        select: { pageId: true },
        take: 1,
      },
    },
  });

  if (!page) {
    throw new NotFoundError("Page not found");
  }

  const allNodes = await db.page.findMany({
    where: { workspaceId },
    select: { id: true, title: true, icon: true, parentId: true },
  });
  const nodeMap = new Map<string, BreadcrumbNode>(allNodes.map((n) => [n.id, n]));
  const breadcrumbs = buildBreadcrumbs(page.id, nodeMap);

  return {
    id: page.id,
    workspaceId: page.workspaceId,
    parentId: page.parentId,
    databaseId: page.databaseId,
    kind: page.kind,
    title: page.title,
    icon: page.icon,
    coverUrl: page.coverUrl,
    position: page.position,
    isArchived: page.isArchived,
    isFavorite: page.favorites.length > 0,
    breadcrumbs,
    updatedAt: page.updatedAt.toISOString(),
  };
}

export async function updatePage(
  workspaceId: string,
  pageId: string,
  input: { title?: string; icon?: string | null; coverUrl?: string | null }
): Promise<PageDetail> {
  await requireMember(workspaceId, MembershipRole.member);

  const existing = await db.page.findFirst({
    where: { id: pageId, workspaceId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Page not found");
  }

  await db.page.update({
    where: { id: pageId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
      ...(input.coverUrl !== undefined ? { coverUrl: input.coverUrl } : {}),
    },
  });

  await indexPageForSearch(pageId);
  void emitWebhookEvent(workspaceId, "page.updated", {
    pageId,
    title: input.title,
  });

  return getPage(workspaceId, pageId);
}

export async function movePage(
  workspaceId: string,
  pageId: string,
  input: { newParentId: string | null; afterId: string | null }
): Promise<{ id: string; parentId: string | null; position: string }> {
  await requireMember(workspaceId, MembershipRole.member);

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId, isArchived: false },
    select: { id: true, parentId: true, position: true },
  });
  if (!page) {
    throw new NotFoundError("Page not found");
  }

  if (input.newParentId !== null) {
    const newParent = await db.page.findFirst({
      where: { id: input.newParentId, workspaceId, isArchived: false },
      select: { id: true },
    });
    if (!newParent) {
      throw new NotFoundError("Destination parent page not found");
    }
  }

  const allActive = await db.page.findMany({
    where: { workspaceId, isArchived: false },
    select: { id: true, parentId: true, position: true },
  });

  const parentLookup = new Map<string, string | null>(allActive.map((n) => [n.id, n.parentId]));
  if (wouldCreateCycle(pageId, input.newParentId, parentLookup)) {
    throw new BadRequestError("Cannot move a page into itself or its own descendant");
  }

  const siblings = allActive.filter((n) => n.parentId === input.newParentId);
  let position: string;
  try {
    position = computeMovePosition(siblings, pageId, input.afterId);
  } catch (err) {
    throw new BadRequestError(
      err instanceof Error ? err.message : "Invalid sibling target for move"
    );
  }

  // Fractional indexing: update only the moved row.
  const updated = await db.page.update({
    where: { id: pageId },
    data: {
      parentId: input.newParentId,
      position,
    },
    select: {
      id: true,
      parentId: true,
      position: true,
    },
  });

  return updated;
}

export async function archivePage(
  workspaceId: string,
  pageId: string
): Promise<{ archivedIds: string[] }> {
  await requireMember(workspaceId, MembershipRole.member);

  const existing = await db.page.findFirst({
    where: { id: pageId, workspaceId, isArchived: false },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Page not found");
  }

  const activePages = await db.page.findMany({
    where: { workspaceId, isArchived: false },
    select: { id: true, parentId: true },
  });

  const idsToArchive = collectDescendantIds(pageId, activePages);

  await db.page.updateMany({
    where: {
      workspaceId,
      id: { in: idsToArchive },
    },
    data: {
      isArchived: true,
      archivedAt: new Date(),
    },
  });

  return { archivedIds: idsToArchive };
}

export async function restorePage(
  workspaceId: string,
  pageId: string
): Promise<{ restoredIds: string[]; parentId: string | null; databaseId: string | null }> {
  await requireMember(workspaceId, MembershipRole.member);

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId, isArchived: true },
    select: { id: true, parentId: true, databaseId: true, position: true },
  });
  if (!page) {
    throw new NotFoundError("Archived page not found");
  }

  if (page.databaseId) {
    const parentDb = await db.page.findFirst({
      where: { id: page.databaseId, workspaceId, isArchived: false },
      select: { id: true },
    });
    if (!parentDb) {
      throw new BadRequestError("Restore the parent database before restoring this row");
    }

    await db.page.update({
      where: { id: pageId },
      data: {
        isArchived: false,
        archivedAt: null,
      },
    });
    void notifyDatabaseChanged(workspaceId, page.databaseId);

    return { restoredIds: [pageId], parentId: page.parentId, databaseId: page.databaseId };
  }

  let targetParentId = page.parentId;
  let newPosition: string | undefined;

  if (targetParentId) {
    const parent = await db.page.findFirst({
      where: { id: targetParentId, workspaceId, isArchived: false },
      select: { id: true },
    });
    if (!parent) {
      targetParentId = null;
      const rootSiblings = await db.page.findMany({
        where: { workspaceId, parentId: null, isArchived: false },
        select: { position: true },
      });
      newPosition = computeAppendPosition(rootSiblings);
    }
  }

  const archivedPages = await db.page.findMany({
    where: { workspaceId, isArchived: true },
    select: { id: true, parentId: true },
  });
  const idsToRestore = collectDescendantIds(pageId, archivedPages);

  await db.$transaction(async (tx) => {
    await tx.page.updateMany({
      where: {
        workspaceId,
        id: { in: idsToRestore },
      },
      data: {
        isArchived: false,
        archivedAt: null,
      },
    });

    if (targetParentId !== page.parentId || newPosition !== undefined) {
      await tx.page.update({
        where: { id: pageId },
        data: {
          parentId: targetParentId,
          ...(newPosition !== undefined ? { position: newPosition } : {}),
        },
      });
    }
  });

  return { restoredIds: idsToRestore, parentId: targetParentId, databaseId: null };
}

export async function deletePageForever(workspaceId: string, pageId: string): Promise<void> {
  await requireMember(workspaceId, MembershipRole.member);

  const existing = await db.page.findFirst({
    where: { id: pageId, workspaceId, isArchived: true },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Archived page not found");
  }

  await db.page.delete({
    where: { id: pageId },
  });
}

export async function setPageFavorite(
  workspaceId: string,
  pageId: string,
  isFavorite: boolean
): Promise<{ isFavorite: boolean }> {
  const actor = await requireMember(workspaceId, MembershipRole.guest);

  const existing = await db.page.findFirst({
    where: { id: pageId, workspaceId, isArchived: false },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Page not found");
  }

  if (isFavorite) {
    await db.pageFavorite.upsert({
      where: {
        userId_pageId: { userId: actor.userId, pageId },
      },
      update: {},
      create: { userId: actor.userId, pageId },
    });
  } else {
    await db.pageFavorite.deleteMany({
      where: { userId: actor.userId, pageId },
    });
  }

  return { isFavorite };
}

export async function uploadPageCover(
  workspaceId: string,
  pageId: string,
  file: { buffer: Buffer; mimeType: string; size: number }
): Promise<{ coverUrl: string }> {
  await requireMember(workspaceId, MembershipRole.member);

  const existing = await db.page.findFirst({
    where: { id: pageId, workspaceId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Page not found");
  }

  if (!isAllowedAvatarMime(file.mimeType)) {
    throw new BadRequestError("Unsupported image format. Use PNG, JPEG, WebP, or GIF.");
  }
  if (file.size > MAX_COVER_BYTES) {
    throw new BadRequestError("Cover image must be 5 MB or smaller.");
  }

  const key = await uploadPageCoverToS3(workspaceId, pageId, file.buffer, file.mimeType);
  const coverUrl = `/api/files/${key}`;

  await db.page.update({
    where: { id: pageId },
    data: { coverUrl },
  });

  return { coverUrl };
}
