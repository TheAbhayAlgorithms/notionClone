import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { instantiateTemplate } from "@/server/services/templates";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const instantiateSchema = z.object({
  templateId: z.string().uuid().optional(),
  builtinId: z.string().min(1).max(80).optional(),
  parentId: z.string().uuid().nullable().optional(),
  databaseId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(160).optional(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const body = instantiateSchema.parse(await req.json());
    const page = await instantiateTemplate(wsId, body);
    return NextResponse.json({ page }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
