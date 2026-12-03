import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { movePage } from "@/server/services/pages";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { movePageSchema } from "@/server/validation/pages";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    await requirePageCan(pid, "edit");
    const body: unknown = await req.json();
    const parsed = movePageSchema.parse(body);
    const moved = await movePage(wsId, pid, parsed);
    return NextResponse.json({ page: moved });
  } catch (error) {
    return handleApiError(error);
  }
}
