import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { startWorkspaceExportJob } from "@/server/services/import-export";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const exportBodySchema = z.object({
  format: z.enum(["markdown", "html", "pdf", "json"]).default("markdown"),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const raw = await req.json().catch(() => ({}));
    const body = exportBodySchema.parse(raw);
    const job = await startWorkspaceExportJob(wsId, body.format);
    return NextResponse.json({ job }, { status: 202 });
  } catch (error) {
    return handleApiError(error);
  }
}
