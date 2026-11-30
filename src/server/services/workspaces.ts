import { MembershipRole } from "@prisma/client";
import { db } from "@/lib/db";
import { NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";

export interface WorkspaceSummary {
  id: string;
  name: string;
  icon: string | null;
  role: MembershipRole;
  createdAt: Date;
}

export async function listUserWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
  const memberships = await db.membership.findMany({
    where: { userId },
    include: {
      workspace: {
        select: {
          id: true,
          name: true,
          icon: true,
          createdAt: true,
        },
      },
    },
    orderBy: {
      workspace: { createdAt: "asc" },
    },
  });

  return memberships.map((m) => ({
    id: m.workspace.id,
    name: m.workspace.name,
    icon: m.workspace.icon,
    role: m.role,
    createdAt: m.workspace.createdAt,
  }));
}

export async function getWorkspaceForMember(workspaceId: string): Promise<WorkspaceSummary> {
  const member = await requireMember(workspaceId, MembershipRole.guest);
  const workspace = await db.workspace.findUnique({
    where: { id: workspaceId },
    select: { id: true, name: true, icon: true, createdAt: true },
  });

  if (!workspace) {
    throw new NotFoundError("Workspace not found");
  }

  return {
    ...workspace,
    role: member.role,
  };
}

export async function createWorkspace(
  userId: string,
  input: { name: string; icon?: string }
): Promise<WorkspaceSummary> {
  const workspace = await db.workspace.create({
    data: {
      name: input.name,
      icon: input.icon ?? "📝",
      memberships: {
        create: {
          userId,
          role: MembershipRole.owner,
        },
      },
    },
    select: {
      id: true,
      name: true,
      icon: true,
      createdAt: true,
    },
  });

  return {
    ...workspace,
    role: MembershipRole.owner,
  };
}

export async function renameWorkspace(
  workspaceId: string,
  input: { name: string; icon?: string }
): Promise<WorkspaceSummary> {
  const member = await requireMember(workspaceId, MembershipRole.admin);

  const workspace = await db.workspace.update({
    where: { id: workspaceId },
    data: {
      name: input.name,
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
    },
    select: {
      id: true,
      name: true,
      icon: true,
      createdAt: true,
    },
  });

  return {
    ...workspace,
    role: member.role,
  };
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  await requireMember(workspaceId, MembershipRole.owner);
  await db.workspace.delete({
    where: { id: workspaceId },
  });
}
