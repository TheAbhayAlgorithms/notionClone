import { describe, expect, it } from "vitest";
import {
  acceptInviteSchema,
  createInviteSchema,
  createWorkspaceSchema,
  updateMemberRoleSchema,
  updateProfileSchema,
} from "@/server/validation/auth-workspaces";

describe("auth and workspace Zod schemas", () => {
  it("validates and trims workspace creation input", () => {
    const parsed = createWorkspaceSchema.parse({ name: "  Product Team  ", icon: "🚀" });
    expect(parsed).toEqual({ name: "Product Team", icon: "🚀" });
    expect(() => createWorkspaceSchema.parse({ name: "   " })).toThrow();
  });

  it("normalizes invite email to lowercase and defaults role to member", () => {
    const parsed = createInviteSchema.parse({ email: " Alice@Example.COM " });
    expect(parsed).toEqual({ email: "alice@example.com", role: "member" });
    expect(() => createInviteSchema.parse({ email: "alice@example.com", role: "owner" })).toThrow();
  });

  it("validates invite acceptance, role update, and profile update", () => {
    expect(acceptInviteSchema.parse({ token: "abc123" })).toEqual({ token: "abc123" });
    expect(updateMemberRoleSchema.parse({ role: "admin" })).toEqual({ role: "admin" });
    expect(updateProfileSchema.parse({ name: "Abhay" })).toEqual({ name: "Abhay" });
    expect(() => updateProfileSchema.parse({ name: "" })).toThrow();
  });
});
