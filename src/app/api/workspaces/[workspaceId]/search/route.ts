import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { searchWorkspace } from "@/server/services/search";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const searchQuerySchema = z.object({
  q: z.string().max(200).default(""),
  createdBy: z.string().uuid().optional(),
  dateFrom: z.string().max(32).optional(),
  dateTo: z.string().max(32).optional(),
  inPageId: z.string().uuid().optional(),
  type: z.enum(["all", "page", "database", "row"]).optional(),
});

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);

    const sp = req.nextUrl.searchParams;
    const parsed = searchQuerySchema.parse({
      q: sp.get("q") ?? "",
      createdBy: sp.get("createdBy") || undefined,
      dateFrom: sp.get("dateFrom") || undefined,
      dateTo: sp.get("dateTo") || undefined,
      inPageId: sp.get("inPageId") || undefined,
      type: sp.get("type") || undefined,
    });

    const hits = await searchWorkspace(wsId, {
      query: parsed.q,
      filters: {
        createdBy: parsed.createdBy,
        dateFrom: parsed.dateFrom,
        dateTo: parsed.dateTo,
        inPageId: parsed.inPageId,
        kind: parsed.type,
      },
    });

    return NextResponse.json({ hits });
  } catch (error) {
    return handleApiError(error);
  }
}
