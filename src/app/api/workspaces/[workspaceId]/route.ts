import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import {
  deleteWorkspace,
  getWorkspaceForMember,
  renameWorkspace,
} from "@/server/services/workspaces";
import { renameWorkspaceSchema, uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const id = uuidParamSchema.parse(workspaceId);
    const workspace = await getWorkspaceForMember(id);
    return NextResponse.json({ workspace });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const id = uuidParamSchema.parse(workspaceId);
    const body: unknown = await req.json();
    const parsed = renameWorkspaceSchema.parse(body);
    const workspace = await renameWorkspace(id, parsed);
    return NextResponse.json({ workspace });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const id = uuidParamSchema.parse(workspaceId);
    await deleteWorkspace(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
