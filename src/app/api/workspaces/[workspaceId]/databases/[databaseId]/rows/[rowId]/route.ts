import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { deleteRow, updateRowProperty } from "@/server/services/databases";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { updateRowPropertySchema } from "@/server/validation/databases";

type RouteContext = {
  params: Promise<{ workspaceId: string; databaseId: string; rowId: string }>;
};

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, rowId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const rId = uuidParamSchema.parse(rowId);
    await requirePageCan(dbId, "edit");
    const body: unknown = await req.json();
    const parsed = updateRowPropertySchema.parse(body);
    const result = await updateRowProperty(wsId, dbId, rId, parsed.propertyId, parsed.value);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, rowId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const rId = uuidParamSchema.parse(rowId);
    await requirePageCan(dbId, "edit");
    await deleteRow(wsId, dbId, rId);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
