import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { deleteView, updateView } from "@/server/services/views";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { updateViewSchema } from "@/server/validation/views";

type RouteContext = {
  params: Promise<{ workspaceId: string; databaseId: string; viewId: string }>;
};

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, viewId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const vId = uuidParamSchema.parse(viewId);
    await requirePageCan(dbId, "edit");
    const body: unknown = await req.json();
    const parsed = updateViewSchema.parse(body);
    const view = await updateView(wsId, dbId, vId, parsed);
    return NextResponse.json({ view });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, viewId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const vId = uuidParamSchema.parse(viewId);
    await requirePageCan(dbId, "edit");
    await deleteView(wsId, dbId, vId);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
