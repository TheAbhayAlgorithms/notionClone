import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { deleteProperty, updateProperty } from "@/server/services/databases";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { updatePropertySchema } from "@/server/validation/databases";

type RouteContext = {
  params: Promise<{ workspaceId: string; databaseId: string; propertyId: string }>;
};

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, propertyId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const propId = uuidParamSchema.parse(propertyId);
    await requirePageCan(dbId, "edit");
    const body: unknown = await req.json();
    const parsed = updatePropertySchema.parse(body);
    const property = await updateProperty(wsId, dbId, propId, parsed);
    return NextResponse.json({ property });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, propertyId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const propId = uuidParamSchema.parse(propertyId);
    await requirePageCan(dbId, "edit");
    await deleteProperty(wsId, dbId, propId);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
