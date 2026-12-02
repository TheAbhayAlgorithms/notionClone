import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { quickFindWorkspace } from "@/server/services/quick-find";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const q = req.nextUrl.searchParams.get("q") ?? "";
    const result = await quickFindWorkspace(wsId, q);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
