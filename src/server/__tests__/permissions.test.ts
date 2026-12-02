import { describe, expect, it, vi } from "vitest";
import { MembershipRole } from "@prisma/client";

vi.mock("@/server/auth", () => ({
  requireUser: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    membership: {
      findUnique: vi.fn(),
    },
  },
}));

import { db } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { ForbiddenError, UnauthorizedError } from "@/server/errors";
import { hasMinRole, requireMember, type RequireMemberDeps } from "@/server/permissions";

describe("hasMinRole", () => {
  const roles: MembershipRole[] = ["guest", "member", "admin", "owner"];

  it("enforces guest < member < admin < owner hierarchy", () => {
    for (let i = 0; i < roles.length; i++) {
      for (let j = 0; j < roles.length; j++) {
        const actual = roles[i]!;
        const required = roles[j]!;
        expect(hasMinRole(actual, required)).toBe(i >= j);
      }
    }
  });
});

describe("requireMember", () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const userId = "22222222-2222-4222-8222-222222222222";

  it("throws UnauthorizedError when user is not signed in", async () => {
    const deps: RequireMemberDeps = {
      getUserId: async () => {
        throw new UnauthorizedError("Authentication required");
      },
      findMembership: async () => null,
    };

    await expect(requireMember(workspaceId, "guest", deps)).rejects.toBeInstanceOf(
      UnauthorizedError
    );
  });

  it("throws ForbiddenError when user is not a member of the workspace", async () => {
    const deps: RequireMemberDeps = {
      getUserId: async () => userId,
      findMembership: async () => null,
    };

    await expect(requireMember(workspaceId, "guest", deps)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws ForbiddenError when user role is below minRole", async () => {
    const deps: RequireMemberDeps = {
      getUserId: async () => userId,
      findMembership: async () => ({ role: "member" }),
    };

    await expect(requireMember(workspaceId, "admin", deps)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(requireMember(workspaceId, "owner", deps)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("returns MemberContext when user meets minRole", async () => {
    const deps: RequireMemberDeps = {
      getUserId: async () => userId,
      findMembership: async () => ({ role: "admin" }),
    };

    await expect(requireMember(workspaceId, "member", deps)).resolves.toEqual({
      userId,
      workspaceId,
      role: "admin",
    });
    await expect(requireMember(workspaceId, "admin", deps)).resolves.toEqual({
      userId,
      workspaceId,
      role: "admin",
    });
  });

  it("defaults minRole to guest", async () => {
    const deps: RequireMemberDeps = {
      getUserId: async () => userId,
      findMembership: async () => ({ role: "guest" }),
    };

    await expect(requireMember(workspaceId, undefined, deps)).resolves.toEqual({
      userId,
      workspaceId,
      role: "guest",
    });
  });

  it("uses requireUser and db.membership.findUnique by default", async () => {
    vi.mocked(requireUser).mockResolvedValueOnce({
      id: userId,
      email: "member@example.com",
      name: "Member",
      avatarUrl: null,
    });
    vi.mocked(db.membership.findUnique).mockResolvedValueOnce({
      workspaceId,
      userId,
      role: "owner",
    });

    await expect(requireMember(workspaceId, "admin")).resolves.toEqual({
      userId,
      workspaceId,
      role: "owner",
    });
    expect(db.membership.findUnique).toHaveBeenCalledWith({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true },
    });
  });
});
