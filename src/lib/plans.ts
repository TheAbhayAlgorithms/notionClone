export type WorkspacePlanId = "free" | "team" | "enterprise";

export interface PlanLimits {
  id: WorkspacePlanId;
  name: string;
  maxPages: number;
  maxMembers: number;
  historyDays: number;
  monthlyAiCredits: number;
}

export const PLAN_LIMITS: Record<WorkspacePlanId, PlanLimits> = {
  free: {
    id: "free",
    name: "Free",
    maxPages: 1000,
    maxMembers: 5,
    historyDays: 30,
    monthlyAiCredits: 50,
  },
  team: {
    id: "team",
    name: "Team",
    maxPages: 50_000,
    maxMembers: 100,
    historyDays: 90,
    monthlyAiCredits: 2000,
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise",
    maxPages: Number.MAX_SAFE_INTEGER,
    maxMembers: Number.MAX_SAFE_INTEGER,
    historyDays: 365,
    monthlyAiCredits: 50_000,
  },
};

export function getPlanLimits(plan: string | null | undefined): PlanLimits {
  if (plan === "team" || plan === "enterprise") {
    return PLAN_LIMITS[plan];
  }
  return PLAN_LIMITS.free;
}

export function isWithinPlanLimit(currentCount: number, maxAllowed: number): boolean {
  return currentCount < maxAllowed;
}
