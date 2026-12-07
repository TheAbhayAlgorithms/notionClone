import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { handleApiError } from "@/server/errors";
import { requireMember } from "@/server/permissions";
import { updateWorkspaceAiSettings } from "@/server/services/ai";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const settingsSchema = z.object({
  aiEnabled: z.boolean(),
});

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    await requireMember(wsId, "guest");
    const ws = await db.workspace.findUnique({
      where: { id: wsId },
      select: { aiEnabled: true },
    });
    return NextResponse.json({ aiEnabled: ws?.aiEnabled ?? true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const body = settingsSchema.parse(await req.json());
    const updated = await updateWorkspaceAiSettings(wsId, body.aiEnabled);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
