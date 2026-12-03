import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { duplicatePageTree } from "@/server/services/templates";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

const duplicateSchema = z.object({
  includeDatabaseRows: z.boolean().optional(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pId = uuidParamSchema.parse(pageId);
    await requirePageCan(pId, "view");
    const body = duplicateSchema.parse(await req.json().catch(() => ({})));
    const result = await duplicatePageTree(wsId, pId, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
