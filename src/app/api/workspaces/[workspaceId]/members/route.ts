import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { listMembersAndInvites } from "@/server/services/members";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const id = uuidParamSchema.parse(workspaceId);
    const data = await listMembersAndInvites(id);
    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
