import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { moveRow } from "@/server/services/views";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { moveRowSchema } from "@/server/validation/views";

type RouteContext = {
  params: Promise<{ workspaceId: string; databaseId: string; rowId: string }>;
};

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, rowId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const rId = uuidParamSchema.parse(rowId);
    const body: unknown = await req.json();
    const parsed = moveRowSchema.parse(body);
    const row = await moveRow(wsId, dbId, rId, parsed);
    return NextResponse.json({ row });
  } catch (error) {
    return handleApiError(error);
  }
}
