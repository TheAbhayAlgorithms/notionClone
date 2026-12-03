import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { searchDatabasePickerRows } from "@/server/services/relations";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; databaseId: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    await requirePageCan(dbId, "view");
    const q = req.nextUrl.searchParams.get("q") ?? "";
    const rows = await searchDatabasePickerRows(wsId, dbId, q);
    return NextResponse.json({ rows });
  } catch (error) {
    return handleApiError(error);
  }
}
