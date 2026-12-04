import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { requirePageCan } from "@/server/permissions";
import { exportSinglePage } from "@/server/services/import-export";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; pageId: string }> };

const formatSchema = z.enum(["markdown", "html", "pdf", "json", "zip"]).default("markdown");

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, pageId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const pId = uuidParamSchema.parse(pageId);
    await requirePageCan(pId, "view");
    const format = formatSchema.parse(req.nextUrl.searchParams.get("format") ?? "markdown");

    const file = await exportSinglePage(wsId, pId, format);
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
