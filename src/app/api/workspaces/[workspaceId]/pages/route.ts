import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { createPage, listChildren } from "@/server/services/pages";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { createPageSchema } from "@/server/validation/pages";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const parentIdRaw = req.nextUrl.searchParams.get("parentId");
    const parentId = parentIdRaw ? uuidParamSchema.parse(parentIdRaw) : null;
    const pages = await listChildren(wsId, parentId);
    return NextResponse.json({ pages });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const body: unknown = await req.json().catch(() => ({}));
    const parsed = createPageSchema.parse(body);
    const page = await createPage(wsId, parsed);
    return NextResponse.json({ page }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
