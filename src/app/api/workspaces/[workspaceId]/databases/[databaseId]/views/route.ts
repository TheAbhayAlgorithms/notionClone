import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { createView } from "@/server/services/views";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { createViewSchema } from "@/server/validation/views";

type RouteContext = { params: Promise<{ workspaceId: string; databaseId: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const body: unknown = await req.json();
    const parsed = createViewSchema.parse(body);
    const view = await createView(wsId, dbId, parsed);
    return NextResponse.json({ view }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
