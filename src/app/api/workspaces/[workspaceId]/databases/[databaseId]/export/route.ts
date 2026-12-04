import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { exportDatabase } from "@/server/services/import-export";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; databaseId: string }> };

const formatSchema = z.enum(["csv", "json"]).default("csv");

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, databaseId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const dbId = uuidParamSchema.parse(databaseId);
    await requirePageCan(dbId, "view");
    const format = formatSchema.parse(req.nextUrl.searchParams.get("format") ?? "csv");

    const file = await exportDatabase(wsId, dbId, format);
    return new NextResponse(new Uint8Array(file.body), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `attachment; filename="${file.fileName}"`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
