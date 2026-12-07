import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { revokeApiToken } from "@/server/services/public-api";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; tokenId: string }> };

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, tokenId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const tId = uuidParamSchema.parse(tokenId);
    await revokeApiToken(wsId, tId);
    return NextResponse.json({ revoked: true });
  } catch (error) {
    return handleApiError(error);
  }
}
