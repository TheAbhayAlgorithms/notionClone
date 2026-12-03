import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { reorderView } from "@/server/services/views";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { reorderViewSchema } from "@/server/validation/views";

type RouteContext = {
  params: Promise<{ workspaceId: string; databaseId: string; viewId: string }>;
};

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, viewId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const vId = uuidParamSchema.parse(viewId);
    await requirePageCan(dbId, "edit");
    const body: unknown = await req.json();
    const parsed = reorderViewSchema.parse(body);
    const view = await reorderView(wsId, dbId, vId, parsed.afterId);
    return NextResponse.json({ view });
  } catch (error) {
    return handleApiError(error);
  }
}
