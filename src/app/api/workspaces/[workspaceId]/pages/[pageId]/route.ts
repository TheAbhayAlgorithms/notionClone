import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { deletePageForever, getPage, updatePage } from "@/server/services/pages";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { updatePageSchema } from "@/server/validation/pages";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    const page = await getPage(wsId, pid);
    return NextResponse.json({ page });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    const body: unknown = await req.json();
    const parsed = updatePageSchema.parse(body);
    const page = await updatePage(wsId, pid, parsed);
    return NextResponse.json({ page });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    await deletePageForever(wsId, pid);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
