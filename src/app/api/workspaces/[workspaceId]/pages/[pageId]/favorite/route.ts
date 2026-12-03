import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { setPageFavorite } from "@/server/services/pages";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { favoritePageSchema } from "@/server/validation/pages";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

export async function PUT(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pid = uuidParamSchema.parse(pageId);
    await requirePageCan(pid, "view");
    const body: unknown = await req.json();
    const parsed = favoritePageSchema.parse(body);
    const result = await setPageFavorite(wsId, pid, parsed.isFavorite);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
