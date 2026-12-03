import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { filterGroupSchema, sortRuleSchema } from "@/lib/database-filters";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { queryDatabaseRows } from "@/server/services/database-query";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; databaseId: string }> };

const queryDatabaseBodySchema = z.object({
  filters: filterGroupSchema.optional(),
  sorts: z.array(sortRuleSchema).max(10).optional(),
  search: z.string().max(200).optional(),
  cursor: z.string().max(200).nullable().optional(),
  limit: z.number().int().min(1).max(10000).optional(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    await requirePageCan(dbId, "view");
    const body = queryDatabaseBodySchema.parse(await req.json());
    const result = await queryDatabaseRows(wsId, dbId, body);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
