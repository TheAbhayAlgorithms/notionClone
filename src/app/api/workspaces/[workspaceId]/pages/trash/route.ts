import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { listTrash } from "@/server/services/pages";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pages = await listTrash(wsId);
    return NextResponse.json({ pages });
  } catch (error) {
    return handleApiError(error);
  }
}
