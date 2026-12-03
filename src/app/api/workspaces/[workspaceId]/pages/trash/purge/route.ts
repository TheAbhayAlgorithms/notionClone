import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { purgeExpiredTrashAndVersions } from "@/server/services/versions";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const purgeSchema = z.object({
  trashRetentionDays: z.number().int().min(1).max(3650).optional(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const rawBody = await req.json().catch(() => ({}));
    const body = purgeSchema.parse(rawBody);
    const result = await purgeExpiredTrashAndVersions({
      workspaceId: wsId,
      trashRetentionDays: body.trashRetentionDays,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
