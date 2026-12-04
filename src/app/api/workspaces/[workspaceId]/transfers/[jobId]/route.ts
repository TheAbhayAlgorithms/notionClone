import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/server/errors";
import { getTransferJob } from "@/server/services/import-export";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string; jobId: string }> };

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId, jobId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const jId = uuidParamSchema.parse(jobId);
    const job = await getTransferJob(wsId, jId);
    return NextResponse.json({ job });
  } catch (error) {
    return handleApiError(error);
  }
}
