import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { createPageVersionSnapshot, listPageVersions } from "@/server/services/versions";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

const createVersionSchema = z.object({
  reason: z.enum(["auto", "manual", "before_restore", "before_import"]).optional(),
});

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pId = uuidParamSchema.parse(pageId);
    await requirePageCan(pId, "view");
    const versions = await listPageVersions(wsId, pId);
    return NextResponse.json({ versions });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    uuidParamSchema.parse(workspaceId);
    const pId = uuidParamSchema.parse(pageId);
    const actor = await requirePageCan(pId, "edit");
    const rawBody = await req.json().catch(() => ({}));
    const body = createVersionSchema.parse(rawBody);
    const version = await createPageVersionSnapshot(pId, actor.userId, body.reason ?? "manual");
    return NextResponse.json({ version }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
