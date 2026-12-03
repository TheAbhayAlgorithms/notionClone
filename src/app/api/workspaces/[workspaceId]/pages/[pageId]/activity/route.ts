import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { listPageActivity } from "@/server/services/comments";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    await requirePageCan(pid, "view");
    const activities = await listPageActivity(wsId, pid);
    return NextResponse.json({ activities });
  } catch (error) {
    return handleApiError(error);
  }
}
