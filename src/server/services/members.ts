import crypto from "node:crypto";
import { MembershipRole } from "@prisma/client";
import { db } from "@/lib/db";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface MemberItem {
  userId: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  role: MembershipRole;
}

export interface PendingInviteItem {
  id: string;
  email: string;
  role: MembershipRole;
  token: string;
  expiresAt: Date;
  createdAt: Date;
}

export async function listMembersAndInvites(workspaceId: string): Promise<{
  members: MemberItem[];
  invites: PendingInviteItem[];
}> {
  await requireMember(workspaceId, MembershipRole.guest);

  const [memberships, invites] = await Promise.all([
    db.membership.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: { id: true, email: true, name: true, avatarUrl: true, image: true },
        },
      },
      orderBy: { user: { createdAt: "asc" } },
    }),
    db.workspaceInvite.findMany({
      where: {
        workspaceId,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        email: true,
        role: true,
        token: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
    members: memberships.map((m) => ({
      userId: m.user.id,
      email: m.user.email,
      name: m.user.name,
      avatarUrl: m.user.avatarUrl ?? m.user.image ?? null,
      role: m.role,
    })),
    invites,
  };
}

export async function inviteMember(
  workspaceId: string,
  input: { email: string; role: MembershipRole }
): Promise<PendingInviteItem> {
  const actor = await requireMember(workspaceId, MembershipRole.admin);

  if (input.role === MembershipRole.owner && actor.role !== MembershipRole.owner) {
    throw new ForbiddenError("Only workspace owners can invite owners");
  }

  const normalizedEmail = input.email.toLowerCase();
  const existingUser = await db.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  if (existingUser) {
    const existingMember = await db.membership.findUnique({
      where: {
        workspaceId_userId: { workspaceId, userId: existingUser.id },
      },
    });
    if (existingMember) {
      throw new ConflictError("User is already a member of this workspace");
    }
  }

  const token = crypto.randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  return db.workspaceInvite.create({
    data: {
      workspaceId,
      email: normalizedEmail,
      role: input.role,
      token,
      invitedById: actor.userId,
      expiresAt,
    },
    select: {
      id: true,
      email: true,
      role: true,
      token: true,
      expiresAt: true,
      createdAt: true,
    },
  });
}

export async function acceptInvite(
  userId: string,
  userEmail: string,
  token: string
): Promise<{ workspaceId: string; role: MembershipRole }> {
  const invite = await db.workspaceInvite.findUnique({
    where: { token },
  });

  if (!invite) {
    throw new NotFoundError("Invite not found");
  }
  if (invite.acceptedAt) {
    throw new BadRequestError("Invite has already been accepted");
  }
  if (invite.expiresAt <= new Date()) {
    throw new BadRequestError("Invite has expired");
  }
  if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
    throw new ForbiddenError("This invite was sent to a different email address");
  }

  await db.$transaction(async (tx) => {
    await tx.membership.upsert({
      where: {
        workspaceId_userId: {
          workspaceId: invite.workspaceId,
          userId,
        },
      },
      update: { role: invite.role },
      create: {
        workspaceId: invite.workspaceId,
        userId,
        role: invite.role,
      },
    });

    await tx.workspaceInvite.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date() },
    });
  });

  return {
    workspaceId: invite.workspaceId,
    role: invite.role,
  };
}

export async function changeMemberRole(
  workspaceId: string,
  targetUserId: string,
  newRole: MembershipRole
): Promise<void> {
  const actor = await requireMember(workspaceId, MembershipRole.admin);

  const target = await db.membership.findUnique({
    where: {
      workspaceId_userId: { workspaceId, userId: targetUserId },
    },
  });

  if (!target) {
    throw new NotFoundError("Member not found");
  }

  if (
    (target.role === MembershipRole.owner || newRole === MembershipRole.owner) &&
    actor.role !== MembershipRole.owner
  ) {
    throw new ForbiddenError("Only owners can change owner roles");
  }

  if (target.role === MembershipRole.owner && newRole !== MembershipRole.owner) {
    const ownerCount = await db.membership.count({
      where: { workspaceId, role: MembershipRole.owner },
    });
    if (ownerCount <= 1) {
      throw new BadRequestError("Workspace must have at least one owner");
    }
  }

  await db.membership.update({
    where: {
      workspaceId_userId: { workspaceId, userId: targetUserId },
    },
    data: { role: newRole },
  });
}

export async function removeMember(workspaceId: string, targetUserId: string): Promise<void> {
  const actor = await requireMember(workspaceId, MembershipRole.admin);

  const target = await db.membership.findUnique({
    where: {
      workspaceId_userId: { workspaceId, userId: targetUserId },
    },
  });

  if (!target) {
    throw new NotFoundError("Member not found");
  }

  if (target.role === MembershipRole.owner) {
    if (actor.role !== MembershipRole.owner) {
      throw new ForbiddenError("Only owners can remove another owner");
    }
    const ownerCount = await db.membership.count({
      where: { workspaceId, role: MembershipRole.owner },
    });
    if (ownerCount <= 1) {
      throw new BadRequestError("Cannot remove the last workspace owner");
    }
  }

  await db.membership.delete({
    where: {
      workspaceId_userId: { workspaceId, userId: targetUserId },
    },
  });
}
