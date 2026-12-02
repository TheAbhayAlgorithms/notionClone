import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { changePropertyType } from "@/server/services/databases";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";
import { changePropertyTypeSchema } from "@/server/validation/databases";

type RouteContext = {
  params: Promise<{ workspaceId: string; databaseId: string; propertyId: string }>;
};

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId, propertyId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    const propId = uuidParamSchema.parse(propertyId);
    const body: unknown = await req.json();
    const parsed = changePropertyTypeSchema.parse(body);
    const result = await changePropertyType(wsId, dbId, propId, parsed);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
