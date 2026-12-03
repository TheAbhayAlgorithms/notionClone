import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { getPageVersionDetail } from "@/server/services/versions";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = {
  params: Promise<{ workspaceId: string; pageId: string; versionId: string }>;
};

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId, versionId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pId = uuidParamSchema.parse(pageId);
    const vId = uuidParamSchema.parse(versionId);
    await requirePageCan(pId, "view");
    const detail = await getPageVersionDetail(wsId, pId, vId);
    return NextResponse.json(detail);
  } catch (error) {
    return handleApiError(error);
  }
}
