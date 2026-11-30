import { z } from "zod";

export const membershipRoleSchema = z.enum(["owner", "admin", "member", "guest"]);
export const inviteRoleSchema = z.enum(["admin", "member", "guest"]);

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1, "Workspace name is required").max(80, "Workspace name too long"),
  icon: z.string().trim().min(1).max(16).optional(),
});

export const renameWorkspaceSchema = z.object({
  name: z.string().trim().min(1, "Workspace name is required").max(80, "Workspace name too long"),
  icon: z.string().trim().min(1).max(16).optional(),
});

export const createInviteSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  role: inviteRoleSchema.default("member"),
});

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(1, "Invite token is required"),
});

export const updateMemberRoleSchema = z.object({
  role: membershipRoleSchema,
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80, "Name too long"),
});

export const uuidParamSchema = z.string().uuid("Invalid ID format");
