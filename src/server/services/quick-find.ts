import { MembershipRole, PageKind } from "@prisma/client";
import { db } from "@/lib/db";
import { requireMember } from "@/server/permissions";

export interface QuickFindPage {
  id: string;
  title: string;
  icon: string | null;
  updatedAt: string;
}

export interface QuickFindMember {
  userId: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
}

export async function quickFindWorkspace(
  workspaceId: string,
  query: string
): Promise<{ pages: QuickFindPage[]; members: QuickFindMember[] }> {
  await requireMember(workspaceId, MembershipRole.guest);

  const trimmed = query.trim();

  const [pages, memberships] = await Promise.all([
    db.page.findMany({
      where: {
        workspaceId,
        isArchived: false,
        kind: PageKind.page,
        ...(trimmed
          ? {
              title: {
                contains: trimmed,
                mode: "insensitive",
              },
            }
          : {}),
      },
      select: {
        id: true,
        title: true,
        icon: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 25,
    }),
    db.membership.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            image: true,
          },
        },
      },
    }),
  ]);

  const qLower = trimmed.toLowerCase();
  const members = memberships
    .map((m) => ({
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      avatarUrl: m.user.avatarUrl ?? m.user.image ?? null,
    }))
    .filter((m) => {
      if (!qLower) return true;
      return (
        m.email.toLowerCase().includes(qLower) || (m.name?.toLowerCase().includes(qLower) ?? false)
      );
    });

  return {
    pages: pages.map((p) => ({
      id: p.id,
      title: p.title,
      icon: p.icon,
      updatedAt: p.updatedAt.toISOString(),
    })),
    members,
  };
}
