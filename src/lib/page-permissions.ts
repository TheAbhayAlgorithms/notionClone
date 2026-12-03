import type { MembershipRole, PagePermissionLevel } from "@prisma/client";

export type PageAction = "view" | "comment" | "edit" | "full";

export const PAGE_LEVEL_RANK: Record<PagePermissionLevel, number> = {
  view: 1,
  comment: 2,
  edit: 3,
  full: 4,
};

export const WORKSPACE_DEFAULT_PAGE_LEVEL: Record<MembershipRole, PagePermissionLevel | null> = {
  owner: "full",
  admin: "full",
  member: "edit",
  guest: null,
};

export interface PagePermissionChainNode {
  id: string;
  isRestricted: boolean;
  explicitLevel: PagePermissionLevel | null;
}

export interface EffectivePermissionResult {
  level: PagePermissionLevel | null;
  inherited: boolean;
  inheritedFromPageId: string | null;
  restrictedByPageId: string | null;
}

/**
 * Pure permission resolution across workspace role, ancestor inheritance, and
 * `isRestricted` overrides. `chain` is ordered from target page (`[0]`) up to root (`[N-1]`).
 */
export function resolveEffectivePagePermission(
  workspaceRole: MembershipRole,
  chain: ReadonlyArray<PagePermissionChainNode>
): EffectivePermissionResult {
  for (let i = 0; i < chain.length; i += 1) {
    const node = chain[i]!;
    if (node.explicitLevel !== null) {
      return {
        level: node.explicitLevel,
        inherited: i > 0,
        inheritedFromPageId: i > 0 ? node.id : null,
        restrictedByPageId: null,
      };
    }

    if (node.isRestricted && workspaceRole !== "owner") {
      return {
        level: null,
        inherited: i > 0,
        inheritedFromPageId: null,
        restrictedByPageId: node.id,
      };
    }
  }

  const defaultLevel = WORKSPACE_DEFAULT_PAGE_LEVEL[workspaceRole];
  return {
    level: defaultLevel,
    inherited: chain.length > 1,
    inheritedFromPageId: chain.length > 1 ? (chain[chain.length - 1]?.id ?? null) : null,
    restrictedByPageId: null,
  };
}

export function isPageLevelSufficient(
  level: PagePermissionLevel | null,
  action: PageAction
): boolean {
  if (!level) return false;
  return PAGE_LEVEL_RANK[level] >= PAGE_LEVEL_RANK[action];
}
