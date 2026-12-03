import { MembershipRole, PagePermissionLevel } from "@prisma/client";
import { db } from "@/lib/db";
import {
  isPageLevelSufficient,
  resolveEffectivePagePermission,
  type PageAction,
  type PagePermissionChainNode,
} from "@/lib/page-permissions";
import { requireUser } from "@/server/auth";
import { ForbiddenError } from "@/server/errors";

export const ROLE_RANK: Record<MembershipRole, number> = {
  guest: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export function hasMinRole(role: MembershipRole, minRole: MembershipRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minRole];
}

export interface MemberContext {
  userId: string;
  workspaceId: string;
  role: MembershipRole;
}

export interface RequireMemberDeps {
  getUserId: () => Promise<string>;
  findMembership: (workspaceId: string, userId: string) => Promise<{ role: MembershipRole } | null>;
}

const defaultDeps: RequireMemberDeps = {
  getUserId: async () => {
    const user = await requireUser();
    return user.id;
  },
  findMembership: async (workspaceId: string, userId: string) => {
    return db.membership.findUnique({
      where: {
        workspaceId_userId: { workspaceId, userId },
      },
      select: { role: true },
    });
  },
};

/**
 * Verifies the current authenticated user is a member of `workspaceId`
 * with at least `minRole`. Throws UnauthorizedError or ForbiddenError otherwise.
 */
export async function requireMember(
  workspaceId: string,
  minRole: MembershipRole = MembershipRole.guest,
  deps: RequireMemberDeps = defaultDeps
): Promise<MemberContext> {
  const userId = await deps.getUserId();
  const membership = await deps.findMembership(workspaceId, userId);

  if (!membership) {
    throw new ForbiddenError("You are not a member of this workspace");
  }

  if (!hasMinRole(membership.role, minRole)) {
    throw new ForbiddenError(`Requires ${minRole} role or higher`);
  }

  return {
    userId,
    workspaceId,
    role: membership.role,
  };
}

export interface CanResult {
  allowed: boolean;
  userId: string;
  workspaceId: string;
  role: MembershipRole;
  level: PagePermissionLevel | null;
  inherited: boolean;
  inheritedFromPageId: string | null;
  restrictedByPageId: string | null;
}

const CACHE_TTL_MS = 5000;
const permissionCache = new Map<string, { value: Omit<CanResult, "allowed">; expiresAt: number }>();

export function invalidatePagePermissionCache(pageId?: string): void {
  if (!pageId) {
    permissionCache.clear();
    return;
  }
  for (const key of permissionCache.keys()) {
    if (key.includes(`:${pageId}`) || key.startsWith(`${pageId}:`)) {
      permissionCache.delete(key);
    }
  }
  // Clear all entries since descendant pages inherit from ancestors
  permissionCache.clear();
}

/**
 * Central permission check used by API routes and realtime auth.
 * Resolves effective permission by walking up the page tree with a short-lived cache.
 */
export async function can(
  user: { id: string } | string,
  action: PageAction,
  pageId: string
): Promise<CanResult> {
  const userId = typeof user === "string" ? user : user.id;
  const cacheKey = `${userId}:${pageId}`;
  const cached = permissionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...cached.value,
      allowed: isPageLevelSufficient(cached.value.level, action),
    };
  }

  const targetPage = await db.page.findUnique({
    where: { id: pageId },
    select: { id: true, workspaceId: true, parentId: true, databaseId: true, isRestricted: true },
  });

  if (!targetPage) {
    return {
      allowed: false,
      userId,
      workspaceId: "",
      role: MembershipRole.guest,
      level: null,
      inherited: false,
      inheritedFromPageId: null,
      restrictedByPageId: null,
    };
  }

  const membership = await db.membership.findUnique({
    where: { workspaceId_userId: { workspaceId: targetPage.workspaceId, userId } },
    select: { role: true },
  });

  if (!membership) {
    return {
      allowed: false,
      userId,
      workspaceId: targetPage.workspaceId,
      role: MembershipRole.guest,
      level: null,
      inherited: false,
      inheritedFromPageId: null,
      restrictedByPageId: null,
    };
  }

  // Walk up ancestor chain (parentId or databaseId)
  const ancestorRows: Array<{ id: string; isRestricted: boolean }> = [
    { id: targetPage.id, isRestricted: targetPage.isRestricted },
  ];
  const seen = new Set<string>([targetPage.id]);
  let cursorId = targetPage.parentId ?? targetPage.databaseId;

  while (cursorId && !seen.has(cursorId) && ancestorRows.length < 32) {
    seen.add(cursorId);
    const parent = await db.page.findUnique({
      where: { id: cursorId },
      select: { id: true, parentId: true, databaseId: true, isRestricted: true },
    });
    if (!parent) break;
    ancestorRows.push({ id: parent.id, isRestricted: parent.isRestricted });
    cursorId = parent.parentId ?? parent.databaseId;
  }

  const explicitPerms = await db.pagePermission.findMany({
    where: {
      userId,
      pageId: { in: ancestorRows.map((a) => a.id) },
    },
    select: { pageId: true, level: true },
  });
  const permByPageId = new Map(explicitPerms.map((p) => [p.pageId, p.level]));

  const chain: PagePermissionChainNode[] = ancestorRows.map((a) => ({
    id: a.id,
    isRestricted: a.isRestricted,
    explicitLevel: permByPageId.get(a.id) ?? null,
  }));

  const resolved = resolveEffectivePagePermission(membership.role, chain);
  const baseValue: Omit<CanResult, "allowed"> = {
    userId,
    workspaceId: targetPage.workspaceId,
    role: membership.role,
    level: resolved.level,
    inherited: resolved.inherited,
    inheritedFromPageId: resolved.inheritedFromPageId,
    restrictedByPageId: resolved.restrictedByPageId,
  };

  permissionCache.set(cacheKey, {
    value: baseValue,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return {
    ...baseValue,
    allowed: isPageLevelSufficient(resolved.level, action),
  };
}

/**
 * Enforces `can(currentUser, action, pageId)` for API route handlers.
 */
export async function requirePageCan(pageId: string, action: PageAction): Promise<CanResult> {
  const user = await requireUser();
  const result = await can(user.id, action, pageId);
  if (!result.allowed) {
    throw new ForbiddenError(`Requires ${action} permission on this page`);
  }
  return result;
}
