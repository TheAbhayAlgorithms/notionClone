import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { getPageBacklinks } from "@/server/services/blocks";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    const backlinks = await getPageBacklinks(wsId, pid);
    return NextResponse.json({ backlinks });
  } catch (error) {
    return handleApiError(error);
  }
}
