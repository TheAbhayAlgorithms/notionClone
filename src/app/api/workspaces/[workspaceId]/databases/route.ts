import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { createDatabase } from "@/server/services/databases";
import { listWorkspaceDatabases } from "@/server/services/relations";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { createDatabaseSchema } from "@/server/validation/databases";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const databases = await listWorkspaceDatabases(wsId);
    return NextResponse.json({ databases });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const body: unknown = await req.json().catch(() => ({}));
    const parsed = createDatabaseSchema.parse(body);
    const database = await createDatabase(wsId, parsed);
    return NextResponse.json({ database }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
