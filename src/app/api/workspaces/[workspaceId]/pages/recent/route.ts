import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { listRecentPages } from "@/server/services/pages";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pages = await listRecentPages(wsId);
    return NextResponse.json({ pages });
  } catch (error) {
    return handleApiError(error);
  }
}
