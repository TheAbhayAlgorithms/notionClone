import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { reorderProperty } from "@/server/services/databases";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { reorderPropertySchema } from "@/server/validation/databases";

type RouteContext = {
  params: Promise<{ workspaceId: string; databaseId: string; propertyId: string }>;
};

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, propertyId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const propId = uuidParamSchema.parse(propertyId);
    await requirePageCan(dbId, "edit");
    const body: unknown = await req.json();
    const parsed = reorderPropertySchema.parse(body);
    const property = await reorderProperty(wsId, dbId, propId, parsed.afterId);
    return NextResponse.json({ property });
  } catch (error) {
    return handleApiError(error);
  }
}
