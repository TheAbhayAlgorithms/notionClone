import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { loadPageContent, savePageContent } from "@/server/services/blocks";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { saveContentSchema } from "@/server/validation/blocks";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    const content = await loadPageContent(wsId, pid);
    return NextResponse.json(content);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    const body: unknown = await req.json();
    const parsed = saveContentSchema.parse(body);
    const result = await savePageContent(wsId, pid, parsed);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
