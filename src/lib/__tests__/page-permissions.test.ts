import { MembershipRole, PagePermissionLevel } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  isPageLevelSufficient,
  resolveEffectivePagePermission,
  type PageAction,
  type PagePermissionChainNode,
} from "@/lib/page-permissions";

describe("permission resolution matrix (role x override x inheritance)", () => {
  const cases: Array<{
    name: string;
    role: MembershipRole;
    chain: PagePermissionChainNode[];
    expectedLevel: PagePermissionLevel | null;
    expectedInherited: boolean;
  }> = [
    {
      name: "owner gets full by default",
      role: "owner",
      chain: [{ id: "p1", isRestricted: false, explicitLevel: null }],
      expectedLevel: "full",
      expectedInherited: false,
    },
    {
      name: "admin gets full by default",
      role: "admin",
      chain: [{ id: "p1", isRestricted: false, explicitLevel: null }],
      expectedLevel: "full",
      expectedInherited: false,
    },
    {
      name: "member gets edit by default",
      role: "member",
      chain: [{ id: "p1", isRestricted: false, explicitLevel: null }],
      expectedLevel: "edit",
      expectedInherited: false,
    },
    {
      name: "guest has no access by default",
      role: "guest",
      chain: [{ id: "p1", isRestricted: false, explicitLevel: null }],
      expectedLevel: null,
      expectedInherited: false,
    },
    {
      name: "guest inherits explicit view permission from parent",
      role: "guest",
      chain: [
        { id: "child", isRestricted: false, explicitLevel: null },
        { id: "parent", isRestricted: false, explicitLevel: "view" },
      ],
      expectedLevel: "view",
      expectedInherited: true,
    },
    {
      name: "child explicit override supersedes parent permission",
      role: "guest",
      chain: [
        { id: "child", isRestricted: false, explicitLevel: "edit" },
        { id: "parent", isRestricted: false, explicitLevel: "view" },
      ],
      expectedLevel: "edit",
      expectedInherited: false,
    },
    {
      name: "restricted page blocks member default inheritance",
      role: "member",
      chain: [{ id: "p1", isRestricted: true, explicitLevel: null }],
      expectedLevel: null,
      expectedInherited: false,
    },
    {
      name: "restricted ancestor blocks child access for member without override",
      role: "member",
      chain: [
        { id: "child", isRestricted: false, explicitLevel: null },
        { id: "parent", isRestricted: true, explicitLevel: null },
      ],
      expectedLevel: null,
      expectedInherited: true,
    },
    {
      name: "restricted page allows user with explicit permission",
      role: "member",
      chain: [{ id: "p1", isRestricted: true, explicitLevel: "comment" }],
      expectedLevel: "comment",
      expectedInherited: false,
    },
    {
      name: "owner retains full access even on restricted page",
      role: "owner",
      chain: [{ id: "p1", isRestricted: true, explicitLevel: null }],
      expectedLevel: "full",
      expectedInherited: false,
    },
  ];

  it.each(cases)("$name", ({ role, chain, expectedLevel, expectedInherited }) => {
    const res = resolveEffectivePagePermission(role, chain);
    expect(res.level).toBe(expectedLevel);
    expect(res.inherited).toBe(expectedInherited);
  });

  it("enforces action rank ordering (view < comment < edit < full)", () => {
    const actions: PageAction[] = ["view", "comment", "edit", "full"];
    expect(actions.map((a) => isPageLevelSufficient("view", a))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(actions.map((a) => isPageLevelSufficient("comment", a))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(actions.map((a) => isPageLevelSufficient("edit", a))).toEqual([true, true, true, false]);
    expect(actions.map((a) => isPageLevelSufficient("full", a))).toEqual([true, true, true, true]);
    expect(actions.map((a) => isPageLevelSufficient(null, a))).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
