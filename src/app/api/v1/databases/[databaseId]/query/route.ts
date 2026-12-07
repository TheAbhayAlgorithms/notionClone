import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { filterGroupSchema, sortRuleSchema } from "@/lib/database-filters";
import { handleApiError } from "@/server/errors";
import { queryDatabaseRows } from "@/server/services/database-query";
import { authenticateApiToken } from "@/server/services/public-api";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ databaseId: string }> };

const queryDatabaseBodySchema = z.object({
  filters: filterGroupSchema.optional(),
  sorts: z.array(sortRuleSchema).max(10).optional(),
  search: z.string().max(200).optional(),
  cursor: z.string().max(200).nullable().optional(),
  limit: z.number().int().min(1).max(100).optional(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { databaseId } = await context.params;
    const dbId = uuidParamSchema.parse(databaseId);
    const { token } = await authenticateApiToken(req.headers.get("authorization"), "read", dbId);
    const raw = await req.json().catch(() => ({}));
    const body = queryDatabaseBodySchema.parse(raw);

    const result = await queryDatabaseRows(token.workspaceId, dbId, body, token.createdBy);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
