import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import {
  deleteIntegration,
  listIntegrations,
  upsertIntegration,
} from "@/server/integrations/adapter";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const createIntegrationSchema = z.object({
  provider: z.enum(["slack", "google_calendar", "github"]),
  name: z.string().trim().min(1).max(100),
  config: z.record(z.string(), z.unknown()).default({}),
});

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const connections = await listIntegrations(wsId);
    return NextResponse.json({ connections });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const body = createIntegrationSchema.parse(await req.json());
    const result = await upsertIntegration(wsId, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const id = uuidParamSchema.parse(req.nextUrl.searchParams.get("id"));
    await deleteIntegration(wsId, id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
