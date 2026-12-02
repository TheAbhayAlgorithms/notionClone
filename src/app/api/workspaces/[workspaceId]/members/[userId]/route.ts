import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { changeMemberRole, removeMember } from "@/server/services/members";
import { updateMemberRoleSchema, uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; userId: string }> };

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, userId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const uid = uuidParamSchema.parse(userId);
    const body: unknown = await req.json();
    const parsed = updateMemberRoleSchema.parse(body);
    await changeMemberRole(wsId, uid, parsed.role);
    return NextResponse.json({ updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, userId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const uid = uuidParamSchema.parse(userId);
    await removeMember(wsId, uid);
    return NextResponse.json({ removed: true });
  } catch (error) {
    return handleApiError(error);
  }
}
