import { NextRequest, NextResponse } from "next/server";
import { createTemplateSchema, TEMPLATE_KINDS, type TemplateKind } from "@/lib/templates";
import { handleApiError } from "@/server/errors";
import { createTemplate, listTemplates } from "@/server/services/templates";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const kindParam = req.nextUrl.searchParams.get("kind");
    const databaseIdParam = req.nextUrl.searchParams.get("databaseId");

    const kind =
      kindParam && (TEMPLATE_KINDS as readonly string[]).includes(kindParam)
        ? (kindParam as TemplateKind)
        : undefined;
    const databaseId = databaseIdParam ? uuidParamSchema.parse(databaseIdParam) : undefined;

    const templates = await listTemplates(wsId, { kind, databaseId });
    return NextResponse.json({ templates });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const body = createTemplateSchema.parse(await req.json());
    const template = await createTemplate(wsId, body);
    return NextResponse.json({ template }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
