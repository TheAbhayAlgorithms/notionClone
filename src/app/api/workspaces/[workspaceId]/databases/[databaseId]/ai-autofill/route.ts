import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { runDatabaseAiAutofill } from "@/server/services/ai";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; databaseId: string }> };

const autofillSchema = z.object({
  propertyId: z.string().uuid(),
  estimateOnly: z.boolean().optional(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    await requirePageCan(dbId, "edit");
    const body = autofillSchema.parse(await req.json());
    const result = await runDatabaseAiAutofill(wsId, dbId, body.propertyId, {
      estimateOnly: body.estimateOnly,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
