import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { deleteWebhook } from "@/server/services/webhooks";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; webhookId: string }> };

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, webhookId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const wId = uuidParamSchema.parse(webhookId);
    await deleteWebhook(wsId, wId);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
