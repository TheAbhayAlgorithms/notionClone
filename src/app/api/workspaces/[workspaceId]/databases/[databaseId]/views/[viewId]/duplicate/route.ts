import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { duplicateView } from "@/server/services/views";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = {
  params: Promise<{ workspaceId: string; databaseId: string; viewId: string }>;
};

export async function POST(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, viewId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const vId = uuidParamSchema.parse(viewId);
    await requirePageCan(dbId, "edit");
    const view = await duplicateView(wsId, dbId, vId);
    return NextResponse.json({ view }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
