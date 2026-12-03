import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { setRowRelations } from "@/server/services/relations";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = {
  params: Promise<{ workspaceId: string; databaseId: string; rowId: string }>;
};

const setRelationsSchema = z.object({
  propertyId: z.string().uuid(),
  targetPageIds: z.array(z.string().uuid()).max(200),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, rowId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const rId = uuidParamSchema.parse(rowId);
    await requirePageCan(dbId, "edit");
    const body = setRelationsSchema.parse(await req.json());
    const result = await setRowRelations(wsId, dbId, rId, body.propertyId, body.targetPageIds);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
