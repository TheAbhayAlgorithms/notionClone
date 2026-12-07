import { MembershipRole } from "@prisma/client";
import { db } from "@/lib/db";
import { getPlanLimits, isWithinPlanLimit, type PlanLimits } from "@/lib/plans";
import { requireMember } from "@/server/permissions";

export interface WorkspacePlanStatus {
  limits: PlanLimits;
  usage: {
    pages: number;
    members: number;
    aiRequestsThisMonth: number;
  };
  featureFlags: Array<{ key: string; enabled: boolean }>;
}

export async function getWorkspacePlanStatus(workspaceId: string): Promise<WorkspacePlanStatus> {
  await requireMember(workspaceId, MembershipRole.guest);

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [ws, pagesCount, membersCount, aiCount, flags] = await Promise.all([
    db.workspace.findUnique({ where: { id: workspaceId }, select: { plan: true } }),
    db.page.count({ where: { workspaceId, isArchived: false } }),
    db.membership.count({ where: { workspaceId } }),
    db.aiUsageLog.count({ where: { workspaceId, createdAt: { gte: monthStart } } }),
    db.featureFlag.findMany({ select: { key: true, enabled: true, plans: true } }),
  ]);

  const limits = getPlanLimits(ws?.plan);
  return {
    limits,
    usage: {
      pages: pagesCount,
      members: membersCount,
      aiRequestsThisMonth: aiCount,
    },
    featureFlags: flags.map((f) => ({
      key: f.key,
      enabled: f.enabled && f.plans.includes(limits.id),
    })),
  };
}

export async function canCreateMorePages(workspaceId: string): Promise<boolean> {
  const [ws, pagesCount] = await Promise.all([
    db.workspace.findUnique({ where: { id: workspaceId }, select: { plan: true } }),
    db.page.count({ where: { workspaceId, isArchived: false } }),
  ]);
  const limits = getPlanLimits(ws?.plan);
  return isWithinPlanLimit(pagesCount, limits.maxPages);
}
