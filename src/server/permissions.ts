import { MembershipRole } from "@prisma/client";
import { db } from "@/lib/db";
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
