import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { getWorkspacePlanStatus } from "@/server/services/plans";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const status = await getWorkspacePlanStatus(wsId);
    return NextResponse.json(status);
  } catch (error) {
    return handleApiError(error);
  }
}
