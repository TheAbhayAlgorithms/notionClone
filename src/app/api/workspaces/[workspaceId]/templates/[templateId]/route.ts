import { NextRequest, NextResponse } from "next/server";
import { updateTemplateSchema } from "@/lib/templates";
import { handleApiError } from "@/server/errors";
import { deleteTemplate, updateTemplate } from "@/server/services/templates";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; templateId: string }> };

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, templateId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const tplId = uuidParamSchema.parse(templateId);
    const body = updateTemplateSchema.parse(await req.json());
    const template = await updateTemplate(wsId, tplId, body);
    return NextResponse.json({ template });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, templateId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const tplId = uuidParamSchema.parse(templateId);
    await deleteTemplate(wsId, tplId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
