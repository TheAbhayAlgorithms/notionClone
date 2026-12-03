import { NextRequest, NextResponse } from "next/server";
import { PagePermissionLevel } from "@prisma/client";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import {
  getPageSharingState,
  inviteOrSetPagePermission,
  removePagePermission,
  togglePageRestricted,
  upsertShareLink,
} from "@/server/services/sharing";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

const patchShareSchema = z.object({
  isRestricted: z.boolean().optional(),
  shareLink: z
    .object({
      isActive: z.boolean().optional(),
      expiresAt: z.string().nullable().optional(),
      allowDuplicate: z.boolean().optional(),
      allowSearchIndex: z.boolean().optional(),
    })
    .optional(),
});

const inviteSchema = z.object({
  email: z.string().trim().email().max(255),
  level: z.nativeEnum(PagePermissionLevel),
});

const removePermSchema = z.object({
  userId: z.string().uuid(),
});

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    await requirePageCan(pid, "view");
    const state = await getPageSharingState(wsId, pid);
    return NextResponse.json({ state });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    await requirePageCan(pid, "full");
    const body = patchShareSchema.parse(await req.json());

    let state = await getPageSharingState(wsId, pid);
    if (body.isRestricted !== undefined) {
      state = await togglePageRestricted(wsId, pid, body.isRestricted);
    }
    if (body.shareLink !== undefined) {
      state = await upsertShareLink(wsId, pid, body.shareLink);
    }
    return NextResponse.json({ state });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    await requirePageCan(pid, "full");
    const body = inviteSchema.parse(await req.json());
    const result = await inviteOrSetPagePermission(wsId, pid, body);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    await requirePageCan(pid, "full");
    const body = removePermSchema.parse(await req.json());
    const state = await removePagePermission(wsId, pid, body.userId);
    return NextResponse.json({ state });
  } catch (error) {
    return handleApiError(error);
  }
}
