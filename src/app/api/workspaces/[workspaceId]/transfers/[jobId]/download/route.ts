import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { getTransferDownload } from "@/server/services/import-export";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; jobId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, jobId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const jId = uuidParamSchema.parse(jobId);
    const file = await getTransferDownload(wsId, jId);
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
