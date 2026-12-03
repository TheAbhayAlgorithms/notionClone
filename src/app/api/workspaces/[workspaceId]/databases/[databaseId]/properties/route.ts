import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { addProperty } from "@/server/services/databases";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { addPropertySchema } from "@/server/validation/databases";

type RouteContext = { params: Promise<{ workspaceId: string; databaseId: string }> };

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    await requirePageCan(dbId, "edit");
    const body: unknown = await req.json();
    const parsed = addPropertySchema.parse(body);
    const property = await addProperty(wsId, dbId, parsed);
    return NextResponse.json({ property }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
