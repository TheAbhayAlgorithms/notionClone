import crypto from "node:crypto";
import { MembershipRole, PageKind, PagePermissionLevel, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { type VersionedPageDocument } from "@/lib/editor-schema";
import { computeAppendPosition } from "@/lib/page-tree";
import { BadRequestError, NotFoundError } from "@/server/errors";
import { invalidatePagePermissionCache, requireMember, requirePageCan } from "@/server/permissions";
import { buildDocumentFromStoredBlocks } from "@/server/services/blocks";

export interface PagePermissionEntryDTO {
  userId: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
  level: PagePermissionLevel;
}

export interface ShareLinkDTO {
  id: string;
  token: string;
  isActive: boolean;
  allowDuplicate: boolean;
  allowSearchIndex: boolean;
  expiresAt: string | null;
}

export interface PermissionAuditLogDTO {
  id: string;
  action: string;
  actorId: string;
  targetEmail: string | null;
  targetUserId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface PageSharingStateDTO {
  pageId: string;
  isRestricted: boolean;
  inherited: boolean;
  inheritedFromPageId: string | null;
  effectiveLevel: PagePermissionLevel | null;
  permissions: PagePermissionEntryDTO[];
  shareLink: ShareLinkDTO | null;
  auditLogs: PermissionAuditLogDTO[];
}

export async function getPageSharingState(
  workspaceId: string,
  pageId: string
): Promise<PageSharingStateDTO> {
  const perm = await requirePageCan(pageId, "view");

  const [page, explicitPerms, shareLink, auditLogs] = await Promise.all([
    db.page.findFirst({
      where: { id: pageId, workspaceId, isArchived: false },
      select: { id: true, isRestricted: true },
    }),
    db.pagePermission.findMany({
      where: { pageId },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatarUrl: true, image: true },
        },
      },
    }),
    db.shareLink.findFirst({
      where: { pageId },
      orderBy: { createdAt: "desc" },
    }),
    db.permissionAuditLog.findMany({
      where: { pageId, workspaceId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  if (!page) throw new NotFoundError("Page not found");

  return {
    pageId: page.id,
    isRestricted: page.isRestricted,
    inherited: perm.inherited,
    inheritedFromPageId: perm.inheritedFromPageId,
    effectiveLevel: perm.level,
    permissions: explicitPerms.map((p) => ({
      userId: p.user.id,
      name: p.user.name,
      email: p.user.email,
      avatarUrl: p.user.avatarUrl ?? p.user.image ?? null,
      level: p.level,
    })),
    shareLink: shareLink
      ? {
          id: shareLink.id,
          token: shareLink.token,
          isActive: shareLink.isActive,
          allowDuplicate: shareLink.allowDuplicate,
          allowSearchIndex: shareLink.allowSearchIndex,
          expiresAt: shareLink.expiresAt ? shareLink.expiresAt.toISOString() : null,
        }
      : null,
    auditLogs: auditLogs.map((l) => ({
      id: l.id,
      action: l.action,
      actorId: l.actorId,
      targetEmail: l.targetEmail,
      targetUserId: l.targetUserId,
      details: (l.details && typeof l.details === "object" ? l.details : {}) as Record<
        string,
        unknown
      >,
      createdAt: l.createdAt.toISOString(),
    })),
  };
}

export async function togglePageRestricted(
  workspaceId: string,
  pageId: string,
  isRestricted: boolean
): Promise<PageSharingStateDTO> {
  const actor = await requirePageCan(pageId, "full");

  await db.$transaction(async (tx) => {
    await tx.page.update({
      where: { id: pageId },
      data: { isRestricted },
    });

    if (isRestricted) {
      await tx.pagePermission.upsert({
        where: { pageId_userId: { pageId, userId: actor.userId } },
        create: { pageId, userId: actor.userId, level: PagePermissionLevel.full },
        update: { level: PagePermissionLevel.full },
      });
    }

    await tx.permissionAuditLog.create({
      data: {
        workspaceId,
        pageId,
        actorId: actor.userId,
        action: "restrict_toggled",
        details: { isRestricted } as Prisma.InputJsonValue,
      },
    });
  });

  invalidatePagePermissionCache(pageId);
  return getPageSharingState(workspaceId, pageId);
}

export async function inviteOrSetPagePermission(
  workspaceId: string,
  pageId: string,
  input: { email: string; level: PagePermissionLevel }
): Promise<{ status: "granted" | "invited"; state: PageSharingStateDTO }> {
  const actor = await requirePageCan(pageId, "full");
  const normalizedEmail = input.email.trim().toLowerCase();

  const existingUser = await db.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true },
  });

  let status: "granted" | "invited" = "granted";

  await db.$transaction(async (tx) => {
    if (existingUser) {
      const existingMembership = await tx.membership.findUnique({
        where: { workspaceId_userId: { workspaceId, userId: existingUser.id } },
      });
      if (!existingMembership) {
        await tx.membership.create({
          data: { workspaceId, userId: existingUser.id, role: MembershipRole.guest },
        });
      }

      await tx.pagePermission.upsert({
        where: { pageId_userId: { pageId, userId: existingUser.id } },
        create: { pageId, userId: existingUser.id, level: input.level },
        update: { level: input.level },
      });

      await tx.permissionAuditLog.create({
        data: {
          workspaceId,
          pageId,
          actorId: actor.userId,
          action: "permission_set",
          targetEmail: normalizedEmail,
          targetUserId: existingUser.id,
          details: { level: input.level } as Prisma.InputJsonValue,
        },
      });
    } else {
      status = "invited";
      const token = crypto.randomBytes(24).toString("base64url");
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await tx.workspaceInvite.create({
        data: {
          workspaceId,
          email: normalizedEmail,
          role: MembershipRole.guest,
          token,
          invitedById: actor.userId,
          expiresAt,
        },
      });

      await tx.permissionAuditLog.create({
        data: {
          workspaceId,
          pageId,
          actorId: actor.userId,
          action: "invite_sent",
          targetEmail: normalizedEmail,
          details: { level: input.level } as Prisma.InputJsonValue,
        },
      });
    }
  });

  invalidatePagePermissionCache(pageId);
  const state = await getPageSharingState(workspaceId, pageId);
  return { status, state };
}

export async function removePagePermission(
  workspaceId: string,
  pageId: string,
  targetUserId: string
): Promise<PageSharingStateDTO> {
  const actor = await requirePageCan(pageId, "full");

  await db.$transaction(async (tx) => {
    await tx.pagePermission.deleteMany({
      where: { pageId, userId: targetUserId },
    });

    await tx.permissionAuditLog.create({
      data: {
        workspaceId,
        pageId,
        actorId: actor.userId,
        action: "permission_removed",
        targetUserId,
        details: {} as Prisma.InputJsonValue,
      },
    });
  });

  invalidatePagePermissionCache(pageId);
  return getPageSharingState(workspaceId, pageId);
}

export async function upsertShareLink(
  workspaceId: string,
  pageId: string,
  input: {
    isActive?: boolean;
    expiresAt?: string | null;
    allowDuplicate?: boolean;
    allowSearchIndex?: boolean;
  }
): Promise<PageSharingStateDTO> {
  const actor = await requirePageCan(pageId, "full");
  const existing = await db.shareLink.findFirst({
    where: { pageId },
    orderBy: { createdAt: "desc" },
  });

  const parsedExpiry =
    input.expiresAt === undefined
      ? undefined
      : input.expiresAt === null || input.expiresAt === ""
        ? null
        : new Date(input.expiresAt);

  if (parsedExpiry && Number.isNaN(parsedExpiry.getTime())) {
    throw new BadRequestError("Invalid expiry date");
  }

  await db.$transaction(async (tx) => {
    if (existing) {
      await tx.shareLink.update({
        where: { id: existing.id },
        data: {
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.allowDuplicate !== undefined ? { allowDuplicate: input.allowDuplicate } : {}),
          ...(input.allowSearchIndex !== undefined
            ? { allowSearchIndex: input.allowSearchIndex }
            : {}),
          ...(parsedExpiry !== undefined ? { expiresAt: parsedExpiry } : {}),
        },
      });

      await tx.permissionAuditLog.create({
        data: {
          workspaceId,
          pageId,
          actorId: actor.userId,
          action: input.isActive === false ? "share_link_revoked" : "share_link_updated",
          details: input as Prisma.InputJsonValue,
        },
      });
    } else {
      const token = crypto.randomBytes(24).toString("base64url");
      await tx.shareLink.create({
        data: {
          pageId,
          token,
          level: "view",
          isActive: input.isActive ?? true,
          allowDuplicate: input.allowDuplicate ?? false,
          allowSearchIndex: input.allowSearchIndex ?? false,
          expiresAt: parsedExpiry ?? null,
          createdBy: actor.userId,
        },
      });

      await tx.permissionAuditLog.create({
        data: {
          workspaceId,
          pageId,
          actorId: actor.userId,
          action: "share_link_created",
          details: input as Prisma.InputJsonValue,
        },
      });
    }
  });

  return getPageSharingState(workspaceId, pageId);
}

export interface PublicSharedPageDTO {
  token: string;
  page: {
    id: string;
    title: string;
    icon: string | null;
    coverUrl: string | null;
    updatedAt: string;
  };
  content: VersionedPageDocument;
  allowDuplicate: boolean;
  allowSearchIndex: boolean;
}

/**
 * Public unauthenticated lookup for a shared web link. Returns null if revoked,
 * expired, or archived.
 */
export async function getPublicSharedPage(token: string): Promise<PublicSharedPageDTO | null> {
  const link = await db.shareLink.findUnique({
    where: { token },
    include: {
      page: {
        select: {
          id: true,
          title: true,
          icon: true,
          coverUrl: true,
          isArchived: true,
          updatedAt: true,
          blocks: {
            select: { id: true, type: true, content: true, position: true },
          },
        },
      },
    },
  });

  if (!link || !link.isActive || link.page.isArchived) return null;
  if (link.expiresAt && link.expiresAt.getTime() <= Date.now()) return null;

  return {
    token: link.token,
    page: {
      id: link.page.id,
      title: link.page.title,
      icon: link.page.icon,
      coverUrl: link.page.coverUrl,
      updatedAt: link.page.updatedAt.toISOString(),
    },
    content: buildDocumentFromStoredBlocks(link.page.blocks),
    allowDuplicate: link.allowDuplicate,
    allowSearchIndex: link.allowSearchIndex,
  };
}

export async function duplicatePublicPageToWorkspace(
  token: string,
  targetWorkspaceId: string
): Promise<{ id: string; workspaceId: string }> {
  const actor = await requireMember(targetWorkspaceId, MembershipRole.member);
  const shared = await getPublicSharedPage(token);
  if (!shared) throw new NotFoundError("Shared page not found or expired");
  if (!shared.allowDuplicate) {
    throw new BadRequestError("Duplication is disabled for this shared page");
  }

  const [sourceBlocks, siblings] = await Promise.all([
    db.block.findMany({
      where: { pageId: shared.page.id },
      select: { type: true, content: true, position: true },
    }),
    db.page.findMany({
      where: { workspaceId: targetWorkspaceId, parentId: null, isArchived: false },
      select: { position: true },
    }),
  ]);

  const created = await db.$transaction(async (tx) => {
    const page = await tx.page.create({
      data: {
        workspaceId: targetWorkspaceId,
        parentId: null,
        kind: PageKind.page,
        title: shared.page.title || "Untitled",
        icon: shared.page.icon,
        coverUrl: shared.page.coverUrl,
        position: computeAppendPosition(siblings),
        createdBy: actor.userId,
      },
      select: { id: true, workspaceId: true },
    });

    if (sourceBlocks.length > 0) {
      await tx.block.createMany({
        data: sourceBlocks.map((b) => ({
          pageId: page.id,
          type: b.type,
          content: b.content as Prisma.InputJsonValue,
          position: b.position,
        })),
      });
    }

    return page;
  });

  return created;
}
