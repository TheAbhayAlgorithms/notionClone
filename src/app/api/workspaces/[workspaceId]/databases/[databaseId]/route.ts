import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { getDatabase } from "@/server/services/databases";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; databaseId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    await requirePageCan(dbId, "view");
    const database = await getDatabase(wsId, dbId);
    return NextResponse.json({ database });
  } catch (error) {
    return handleApiError(error);
  }
}
